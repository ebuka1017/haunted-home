import { clamp01, easeOut, envelope, mulberry32, smooth, type EffectDraw } from "./util";

const REDS = ["#7a0a0a", "#a30f0f", "#5c0606", "#8d0c0c"];

function teardrop(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tail: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - tail);
  ctx.quadraticCurveTo(x + r * 1.1, y - r * 0.6, x + r, y);
  ctx.arc(x, y, r, 0, Math.PI, false);
  ctx.quadraticCurveTo(x - r * 1.1, y - r * 0.6, x, y - tail);
  ctx.fill();
}

/** Droplets fall from the top of the screen and splat on the bottom edge. */
export const bloodDrops: EffectDraw = ({ ctx, w, h, progress, ageMs, durationMs, seed }) => {
  const r = mulberry32(seed);
  const fade = envelope(progress, 0, 0.18);
  ctx.save();
  for (let i = 0; i < 34; i++) {
    const x = r() * w;
    const delay = r() * durationMs * 0.6;
    const size = 2.5 + r() * 3.5;
    const tint = REDS[Math.floor(r() * REDS.length)];
    const t = (ageMs - delay) / 1000;
    if (t < 0) continue;
    const y = 450 * t * t - 20;
    ctx.globalAlpha = fade;
    ctx.fillStyle = tint;
    if (y < h - 4) {
      teardrop(ctx, x, y, size, size * 4.5 + Math.min(40, t * 60));
    } else {
      const since = Math.max(0, (ageMs - delay) / 1000 - Math.sqrt((h + 20) / 450));
      const k = clamp01(since / 0.9);
      ctx.globalAlpha = fade * (1 - k) * 0.9;
      ctx.beginPath();
      ctx.ellipse(x, h - 3, size * (2 + k * 3), size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
};

/** A brief splash of blood, as if something burst behind the glass. */
export const bloodSplash: EffectDraw = ({ ctx, w, h, progress, seed, fx, fy }) => {
  const r = mulberry32(seed);
  const cx = fx * w;
  const cy = fy * h;
  const grow = easeOut(progress / 0.08);
  const alpha = envelope(progress, 0.02, 0.4) * 0.92;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#7d0b0b";
  ctx.beginPath();
  ctx.arc(cx, cy, 34 * grow, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const d = (24 + r() * 150) * grow;
    const s = (3 + r() * 13) * (1 - d / 240);
    ctx.fillStyle = REDS[i % REDS.length];
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.max(1.5, s), 0, Math.PI * 2);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.strokeStyle = REDS[i % REDS.length];
      ctx.lineWidth = Math.max(1.5, s * 0.6);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      ctx.stroke();
    }
  }
  // A slow drip from the middle of the splash.
  const drip = smooth((progress - 0.15) / 0.7) * 120;
  ctx.fillStyle = "#6e0909";
  ctx.fillRect(cx - 3, cy, 6, drip);
  ctx.beginPath();
  ctx.arc(cx, cy + drip, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

function hand(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, scale: number, drips: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.ellipse(0, 12, 34, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  const fingers: [number, number, number][] = [[-26, -4, -0.32], [-9, -22, -0.1], [9, -26, 0.05], [26, -16, 0.26]];
  for (const [fx, fy, a] of fingers) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.roundRect(-7, -48, 14, 58, 7);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(-34, 22);
  ctx.rotate(-1.0);
  ctx.beginPath();
  ctx.roundRect(-7, -38, 14, 44, 7);
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < drips; i++) {
    const dx = -24 + i * 16;
    ctx.fillRect(dx - 2, 38, 4, 18 + ((i * 37) % 30));
  }
  ctx.restore();
}

/** A few bloody handprints appear one after another, then fade. */
export const handprints: EffectDraw = ({ ctx, w, h, progress, seed }) => {
  const r = mulberry32(seed);
  const fadeAll = envelope(progress, 0, 0.3);
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const x = (0.12 + r() * 0.76) * w;
    const y = (0.2 + r() * 0.55) * h;
    const rot = (r() - 0.5) * 1.0;
    const scale = 1.3 + r() * 0.8;
    const appear = smooth((progress - i * 0.16) / 0.04);
    ctx.globalAlpha = appear * fadeAll * 0.82;
    ctx.fillStyle = REDS[i % REDS.length];
    hand(ctx, x, y, rot, scale, 4);
  }
  ctx.restore();
};

/** Blood creeps down from the top edge and along both sides. */
export const bloodDripEdges: EffectDraw = ({ ctx, w, h, progress, seed }) => {
  const r = mulberry32(seed);
  const fade = envelope(progress, 0.04, 0.25);
  ctx.save();
  ctx.globalAlpha = 0.92 * fade;
  const streak = (x: number, y0: number, maxLen: number, width: number, delay: number, horizontal = false) => {
    const k = easeOut(clamp01(progress * 1.5 - delay));
    const len = maxLen * k;
    ctx.fillStyle = REDS[Math.floor(r() * REDS.length)];
    if (horizontal) return;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y0, width, len, width / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y0 + len, width * 0.85, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = "#6a0808";
  ctx.fillRect(0, 0, w, 6 * fade);
  for (let i = 0; i < 16; i++) streak(r() * w, 0, 70 + r() * 240, 5 + r() * 5, r() * 0.5);
  for (let i = 0; i < 6; i++) streak(3 + r() * 4, r() * h * 0.35, 80 + r() * 200, 5 + r() * 4, r() * 0.5);
  for (let i = 0; i < 6; i++) streak(w - 3 - r() * 4, r() * h * 0.35, 80 + r() * 200, 5 + r() * 4, r() * 0.5);
  ctx.restore();
};
