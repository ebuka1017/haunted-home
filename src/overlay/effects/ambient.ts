import { clamp01, envelope, mulberry32, type EffectDraw } from "./util";

/** Creeping fog: large, soft blobs drifting in from the bottom of the screen. */
export const fog: EffectDraw = ({ ctx, w, h, progress, seed }) => {
  const r = mulberry32(seed);
  const a = 0.17 * envelope(progress, 0.2, 0.25);
  if (a <= 0.003) return;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const dir = r() > 0.5 ? 1 : -1;
    const x = (r() * 1.4 - 0.2) * w + (progress - 0.5) * w * 0.3 * dir;
    const y = h * (0.55 + r() * 0.5);
    const rad = (0.22 + r() * 0.25) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(205,215,222,${a})`);
    g.addColorStop(1, "rgba(205,215,222,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.restore();
};

/** Floating motes (dust and embers) drifting slowly upward. */
export const particles: EffectDraw = ({ ctx, w, h, progress, ageMs, seed }) => {
  const r = mulberry32(seed);
  const a = envelope(progress, 0.15, 0.2);
  if (a <= 0.01) return;
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const bx = r() * w;
    const by = r() * h;
    const size = 1.2 + r() * 2.4;
    const speed = 6 + r() * 16;
    const phase = r() * 6.28;
    const ember = r() > 0.8;
    const x = bx + Math.sin(ageMs / 1400 + phase) * 24;
    const y = (((by - (ageMs / 1000) * speed) % h) + h) % h;
    const pulse = 0.55 + 0.45 * Math.sin(ageMs / 700 + phase);
    ctx.fillStyle = ember ? `rgba(255,150,60,${0.1 * a * pulse})` : `rgba(235,222,195,${0.08 * a * pulse})`;
    ctx.beginPath();
    ctx.arc(x, y, size * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ember ? `rgba(255,190,100,${0.75 * a * pulse})` : `rgba(240,230,205,${0.6 * a * pulse})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

function bat(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, flap: number, dir: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * size, size);
  ctx.fillStyle = "#0d0a12";
  ctx.beginPath();
  ctx.ellipse(0, 0, 5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.lineTo(7, -5);
  ctx.lineTo(8, -2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(-6, s * (10 + flap * 9) - 6, -17, s * (6 + flap * 12));
    ctx.quadraticCurveTo(-13, s * (4 + flap * 6), -10, s * (2 + flap * 4));
    ctx.quadraticCurveTo(-8, s * (6 + flap * 6), -5, s * (2 + flap * 3));
    ctx.quadraticCurveTo(-3, s * 2, 0, 1);
    ctx.fill();
  }
  ctx.restore();
}

/** A flock of bats crosses the screen. */
export const bats: EffectDraw = ({ ctx, w, h, progress, ageMs, seed }) => {
  const r = mulberry32(seed);
  const dir = r() > 0.5 ? 1 : -1;
  const count = 6;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const delay = r() * 0.35;
    const baseY = (0.1 + r() * 0.5) * h;
    const phase = r() * 6.28;
    const size = 2.2 + r() * 1.8;
    const q = clamp01((progress - delay) / 0.6);
    if (q <= 0 || q >= 1) continue;
    const x = dir > 0 ? -60 + q * (w + 120) : w + 60 - q * (w + 120);
    const y = baseY + Math.sin(q * Math.PI * 3 + phase) * 55;
    bat(ctx, x, y, size, Math.sin(ageMs / 55 + phase), dir);
  }
  ctx.restore();
};

/** Brief dark figures slip past at the edge of the screen. */
export const shadows: EffectDraw = ({ ctx, w, h, progress, seed }) => {
  const r = mulberry32(seed);
  const a = envelope(progress, 0.25, 0.3) * 0.6;
  if (a <= 0.01) return;
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const fromLeft = r() > 0.5;
    const baseX = fromLeft ? 0.04 + r() * 0.1 : 0.86 + r() * 0.1;
    const x = (baseX + (fromLeft ? 1 : -1) * progress * 0.08) * w;
    const sz = Math.min(h, 1080) * (0.3 + r() * 0.12);
    const feet = h * (0.78 + r() * 0.15);
    const g = ctx.createRadialGradient(x, feet - sz * 0.5, 0, x, feet - sz * 0.5, sz * 0.9);
    g.addColorStop(0, `rgba(0,0,0,${a * 0.5})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - sz, feet - sz * 1.4, sz * 2, sz * 1.6);
    ctx.fillStyle = `rgba(4,3,6,${a})`;
    ctx.beginPath();
    ctx.arc(x, feet - sz * 0.88, sz * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - sz * 0.13, feet - sz * 0.78);
    ctx.quadraticCurveTo(x - sz * 0.2, feet - sz * 0.35, x - sz * 0.11, feet);
    ctx.lineTo(x + sz * 0.11, feet);
    ctx.quadraticCurveTo(x + sz * 0.2, feet - sz * 0.35, x + sz * 0.13, feet - sz * 0.78);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
};

/** Screen shake is applied as a transform by the renderer, not drawn. Smooth, decaying. */
export function shakeOffset(progress: number, seed: number): { x: number; y: number } {
  const decay = Math.pow(1 - clamp01(progress), 2);
  const t = progress * 9;
  const p = (seed % 100) / 16;
  return { x: (Math.sin(t * 6.1 + p) + 0.5 * Math.sin(t * 11.3)) * 7 * decay, y: (Math.cos(t * 7.7 + p) + 0.5 * Math.sin(t * 13.1)) * 5 * decay };
}
