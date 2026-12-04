import type { AnimationDef, AnimationMetadata } from "@/types";

/** Minimal image source so the animator works with <img>, ImageBitmap and node-canvas images. */
export type SheetImage = CanvasImageSource;

export interface FrameSample {
  /** Index into the sheet. */
  index: number;
  finished: boolean;
}

/**
 * Reusable sprite-sheet animator. It reads animation metadata (frame lists, fps, loop),
 * plays named animations with optional transitions, and reports completion. Nothing about
 * a specific creature is hard-coded here.
 */
export class SpriteAnimator {
  readonly meta: AnimationMetadata;
  readonly image: SheetImage | null;
  private columns: number;
  private current: string | null = null;
  private startedAt = 0;
  private next: string | null = null;
  private completed = false;
  onComplete?: (animation: string) => void;

  constructor(meta: AnimationMetadata, image: SheetImage | null, imageWidth?: number) {
    this.meta = meta;
    this.image = image;
    const width = imageWidth ?? (image as { width?: number } | null)?.width ?? meta.frameWidth;
    this.columns = Math.max(1, Math.floor(width / meta.frameWidth));
  }

  /** Pure frame lookup used by both the stateful and stateless paths. */
  static sample(def: AnimationDef, elapsedMs: number): FrameSample {
    const count = def.frames.length;
    if (count === 0) return { index: 0, finished: true };
    const step = Math.floor((Math.max(0, elapsedMs) / 1000) * Math.max(0.0001, def.fps));
    if (def.loop) return { index: def.frames[step % count], finished: false };
    if (step >= count) return { index: def.frames[count - 1], finished: true };
    return { index: def.frames[step], finished: false };
  }

  has(name: string): boolean {
    return name in this.meta.animations;
  }

  get currentAnimation(): string | null {
    return this.current;
  }

  /**
   * Start `name` at time `now` (ms). `elapsedMs` lets a caller join an animation that
   * started earlier (the Rust runtime reports each animation's age). Unknown names fall back
   * to `idle`. If the animation is already playing, nothing restarts.
   */
  play(name: string, now: number, opts: { elapsedMs?: number; then?: string; restart?: boolean } = {}): void {
    const resolved = this.has(name) ? name : this.has("idle") ? "idle" : Object.keys(this.meta.animations)[0];
    if (resolved === undefined) return;
    if (this.current === resolved && !opts.restart) {
      this.next = opts.then ?? this.next;
      return;
    }
    this.current = resolved;
    this.startedAt = now - (opts.elapsedMs ?? 0);
    this.next = opts.then ?? null;
    this.completed = false;
  }

  /** Advance transitions and fire completion. Call once per rendered frame. */
  update(now: number): FrameSample {
    if (!this.current) return { index: 0, finished: true };
    const def = this.meta.animations[this.current];
    const s = SpriteAnimator.sample(def, now - this.startedAt);
    if (s.finished && !this.completed) {
      this.completed = true;
      const done = this.current;
      this.onComplete?.(done);
      if (this.next && this.has(this.next)) {
        this.current = this.next;
        this.next = null;
        this.startedAt = now;
        this.completed = false;
        return SpriteAnimator.sample(this.meta.animations[this.current], 0);
      }
    }
    return s;
  }

  isFinished(now: number): boolean {
    if (!this.current) return true;
    return SpriteAnimator.sample(this.meta.animations[this.current], now - this.startedAt).finished;
  }

  /** Source rectangle of a frame inside the sheet. */
  frameRect(index: number): { sx: number; sy: number; sw: number; sh: number } {
    const { frameWidth: sw, frameHeight: sh } = this.meta;
    return { sx: (index % this.columns) * sw, sy: Math.floor(index / this.columns) * sh, sw, sh };
  }

  /** Draw the current frame centred on (x, y). */
  draw(ctx: CanvasRenderingContext2D, now: number, x: number, y: number, scale = 1): void {
    if (!this.image) return;
    const { index } = this.update(now);
    const r = this.frameRect(index);
    const w = r.sw * scale;
    const h = r.sh * scale;
    ctx.drawImage(this.image, r.sx, r.sy, r.sw, r.sh, x - w / 2, y - h / 2, w, h);
  }
}
