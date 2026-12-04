import type { AnimationMetadata } from "@/types";
import { SpriteAnimator } from "../SpriteAnimator";

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const easeOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);
export const easeIn = (x: number): number => Math.pow(clamp01(x), 3);

/** 0 -> 1 over the first `fadeIn` of progress, 1 -> 0 over the last `fadeOut`. */
export function envelope(p: number, fadeIn: number, fadeOut: number): number {
  const a = fadeIn > 0 ? smooth(p / fadeIn) : 1;
  const b = fadeOut > 0 ? smooth((1 - p) / fadeOut) : 1;
  return Math.min(a, b);
}

export interface LoadedSheet {
  image: CanvasImageSource;
  meta: AnimationMetadata;
}

export type SpriteLookup = (definitionId: string) => LoadedSheet | undefined;

/** Baked scenery props (src/assets/props/<name>.png), e.g. "gravestone". */
export type PropLookup = (name: string) => CanvasImageSource | undefined;

export interface EffectEnv {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** 0..1 over the effect's lifetime. */
  progress: number;
  ageMs: number;
  durationMs: number;
  seed: number;
  /** Anchor as a fraction of the display. */
  fx: number;
  fy: number;
  sprites: SpriteLookup;
  props: PropLookup;
}

export type EffectDraw = (env: EffectEnv) => void;

/** Draw a frame of a creature sprite sheet centred at (x, y). */
export function drawSprite(env: EffectEnv, id: string, animation: string, ageMs: number, x: number, y: number, scale: number, alpha = 1, rotation = 0): void {
  const sheet = env.sprites(id);
  if (!sheet) return;
  const def = sheet.meta.animations[animation] ?? sheet.meta.animations.idle ?? Object.values(sheet.meta.animations)[0];
  if (!def) return;
  const { index } = SpriteAnimator.sample(def, ageMs);
  const cols = Math.max(1, Math.floor((sheet.image as { width?: number }).width! / sheet.meta.frameWidth));
  const sx = (index % cols) * sheet.meta.frameWidth;
  const sy = Math.floor(index / cols) * sheet.meta.frameHeight;
  const w = sheet.meta.frameWidth * scale;
  const h = sheet.meta.frameHeight * scale;
  const { ctx } = env;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  ctx.drawImage(sheet.image, sx, sy, sheet.meta.frameWidth, sheet.meta.frameHeight, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Soft dark vignette used to frame scares. `strength` is the edge opacity (0..1). */
export function vignette(env: EffectEnv, strength: number): void {
  if (strength <= 0.01) return;
  const { ctx, w, h } = env;
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
