import type { ActiveEffect, CreatureDefinition, GameSnapshot, ShotEvent } from "@/types";
import { SnapshotBuffer, type RenderCreature } from "./SnapshotBuffer";
import { SpriteAnimator } from "./SpriteAnimator";
import { EFFECT_DRAWERS, EFFECT_LAYER, shakeOffset } from "./effects";
import type { LoadedSheet } from "./effects/util";
import { loadImage, metaFromDefinition, PROP_URLS, resolveSpriteUrl } from "./sprites";
import { WeaponFx } from "./weaponFx";

/**
 * Draws one display's creatures, weapon visuals and horror effects. It owns no game logic:
 * everything comes from Rust snapshots. One requestAnimationFrame loop (in Overlay.tsx)
 * drives `frame()`, which reports whether anything is still on screen so the loop can stop.
 */
export class CanvasRenderer {
  private ctx: CanvasRenderingContext2D;
  private buffer = new SnapshotBuffer();
  private defs = new Map<string, CreatureDefinition>();
  private sheets = new Map<string, LoadedSheet>();
  private animators = new Map<string, SpriteAnimator>();
  private weaponFx = new WeaponFx();
  private seenEffects = new Set<string>();
  private dirty = false;
  private lastFrame = 0;
  width = 0;
  height = 0;
  onEffectStart?: (e: ActiveEffect) => void;

  private props = new Map<string, HTMLImageElement>();

  constructor(private canvas: HTMLCanvasElement, readonly displayId: number, private debug = false) {
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.resize();
    // Small images; load them up front so prop-based effects are ready when they fire.
    for (const [name, url] of PROP_URLS) {
      loadImage(url)
        .then((img) => this.props.set(name, img))
        .catch(() => undefined);
    }
  }

  private propLookup = (name: string): HTMLImageElement | undefined => this.props.get(name);

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  async setDefinitions(defs: CreatureDefinition[]): Promise<void> {
    const ids = new Set(defs.map((d) => d.id));
    // Drop sheets for removed creatures, and for custom ones so edits reload their artwork.
    for (const [id, def] of this.defs) if (!ids.has(id) || def.isCustom) this.sheets.delete(id);
    this.defs = new Map(defs.map((d) => [d.id, d]));
    await Promise.all(
      defs.map(async (d) => {
        if (this.sheets.has(d.id)) return;
        try {
          const url = await resolveSpriteUrl(d);
          if (!url) return;
          const image = await loadImage(url);
          this.sheets.set(d.id, { image, meta: metaFromDefinition(d) });
        } catch (e) {
          console.warn("sprite load failed", d.id, e);
        }
      }),
    );
  }

  onSnapshot(snap: GameSnapshot, now: number): void {
    this.buffer.push(snap, now);
    const mine = snap.effects.filter((e) => e.displayId === this.displayId);
    const ids = new Set(mine.map((e) => e.id));
    for (const e of mine) {
      if (!this.seenEffects.has(e.id)) this.onEffectStart?.(e);
    }
    this.seenEffects = ids;
  }

  onShot(shot: ShotEvent, now: number): void {
    this.weaponFx.spawn(shot, now);
  }

  private sprites = (id: string): LoadedSheet | undefined => this.sheets.get(id);

  /** Draw one frame. Returns true while there is still something to animate. */
  frame(now: number): boolean {
    const snap = this.buffer.latestSnapshot;
    const creatures = this.buffer.sample(now, this.displayId);
    const effects = snap ? snap.effects.filter((e) => e.displayId === this.displayId) : [];
    if (creatures.length === 0 && effects.length === 0 && !this.weaponFx.active) {
      if (this.dirty) {
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.dirty = false;
        this.animators.clear();
      }
      return false;
    }
    this.dirty = true;
    this.weaponFx.update(now);
    const { ctx } = this;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    const sinceReceive = Math.max(0, now - this.buffer.receivedAt);
    if (snap && !snap.reducedMotion) {
      const shake = effects.find((e) => e.kind === "screen_shake");
      if (shake) {
        const o = shakeOffset(Math.min(1, (shake.ageMs + sinceReceive) / shake.durationMs), shake.seed);
        ctx.translate(o.x, o.y);
      }
    }

    const layered = effects
      .filter((e) => EFFECT_DRAWERS[e.kind])
      .sort((a, b) => (EFFECT_LAYER[a.kind] ?? 3) - (EFFECT_LAYER[b.kind] ?? 3));
    const under = layered.filter((e) => (EFFECT_LAYER[e.kind] ?? 3) < 4);
    const over = layered.filter((e) => (EFFECT_LAYER[e.kind] ?? 3) >= 4);
    for (const e of under) this.drawEffect(e, sinceReceive);

    creatures.sort((a, b) => a.y - b.y);
    const alive = new Set<string>();
    for (const c of creatures) {
      alive.add(c.id);
      this.drawCreature(c, now);
    }
    for (const id of this.animators.keys()) if (!alive.has(id)) this.animators.delete(id);

    for (const e of over) this.drawEffect(e, sinceReceive);
    this.weaponFx.draw(ctx, now);
    ctx.restore();
    this.lastFrame = now;
    return true;
  }

  private drawEffect(e: ActiveEffect, sinceReceive: number): void {
    const draw = EFFECT_DRAWERS[e.kind];
    const ageMs = e.ageMs + sinceReceive;
    draw({
      ctx: this.ctx,
      w: this.width,
      h: this.height,
      progress: Math.min(1, Math.max(0, ageMs / e.durationMs)),
      ageMs,
      durationMs: e.durationMs,
      seed: e.seed,
      fx: e.fx,
      fy: e.fy,
      sprites: this.sprites,
      props: this.propLookup,
    });
  }

  private drawCreature(c: RenderCreature, now: number): void {
    const def = this.defs.get(c.definitionId);
    const sheet = this.sheets.get(c.definitionId);
    if (!def || !sheet) return;
    let anim = this.animators.get(c.id);
    if (!anim) {
      anim = new SpriteAnimator(sheet.meta, sheet.image);
      this.animators.set(c.id, anim);
    }
    anim.play(c.currentAnimation, now, { elapsedMs: c.renderStateAgeMs });
    const { index } = anim.update(now);
    const r = anim.frameRect(index);
    const w = r.sw * def.displayScale;
    const h = r.sh * def.displayScale;
    const { ctx } = this;
    if (c.tethered) {
      ctx.save();
      ctx.strokeStyle = "rgba(240,240,240,0.8)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x, 0);
      ctx.lineTo(c.x, c.y - h * 0.25);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha));
    ctx.translate(c.x, c.y);
    if (c.angle) ctx.rotate(c.angle);
    if (c.flip) ctx.scale(-1, 1);
    ctx.drawImage(sheet.image, r.sx, r.sy, r.sw, r.sh, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (this.debug) {
      ctx.save();
      ctx.strokeStyle = "lime";
      ctx.strokeRect(c.hitbox.x, c.hitbox.y, c.hitbox.width, c.hitbox.height);
      ctx.restore();
    }
  }

  get lastFrameAt(): number {
    return this.lastFrame;
  }
}
