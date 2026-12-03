import { clamp01, drawSprite, easeIn, easeOut, envelope, mulberry32, smooth, vignette, type EffectDraw } from "./util";

/**
 * Jump scares. Every one uses a single smooth rise and fall (no strobing): at most one
 * luminance "flash" per effect, far below the 3-per-second cap.
 */

/** A spider drops from the top of the screen on a thread, hangs, then climbs away. */
export const spiderDrop: EffectDraw = (env) => {
  const { ctx, w, h, progress, ageMs, fx, fy } = env;
  const x = (0.15 + fx * 0.7) * w;
  const hangY = h * (0.38 + fy * 0.25);
  let y: number;
  if (progress < 0.2) y = -140 + (hangY + 140) * easeOut(progress / 0.2);
  else if (progress < 0.72) y = hangY + Math.sin((progress - 0.2) * 26) * 10 * (1 - (progress - 0.2) / 0.52);
  else y = hangY - (hangY + 220) * easeIn((progress - 0.72) / 0.28);
  const sway = Math.sin(ageMs / 260) * (progress < 0.72 && progress > 0.2 ? 0.18 : 0.04);
  ctx.save();
  ctx.strokeStyle = "rgba(235,235,235,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - 70);
  ctx.stroke();
  ctx.restore();
  drawSprite(env, "spider", progress > 0.72 || progress < 0.2 ? "crawl" : "idle", ageMs, x, y, 2.5, 1, Math.PI / 2 + sway);
};

/** A ghost rushes from the distance toward the viewer. */
export const ghostRush: EffectDraw = (env) => {
  const { w, h, progress, ageMs, fx } = env;
  const env01 = envelope(progress, 0.12, 0.3);
  const scale = 0.5 + 5.5 * easeIn(progress);
  vignette(env, 0.45 * env01);
  drawSprite(env, "ghost", "float", ageMs, w * (0.3 + fx * 0.4), h * 0.5, scale, 0.85 * env01);
};

/** A pale face fades in for a moment, then is gone. */
export const face: EffectDraw = ({ ctx, w, h, progress, ageMs, fx, fy }) => {
  const a = envelope(progress, 0.1, 0.4) * 0.95;
  if (a <= 0.01) return;
  const cx = (0.25 + fx * 0.5) * w;
  const cy = (0.3 + fy * 0.3) * h;
  const s = (Math.min(w, h) / 900) * (0.95 + progress * 0.14);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.globalAlpha = a;
  // Dark halo so the face reads on bright backgrounds.
  const halo = ctx.createRadialGradient(0, 0, 80, 0, 0, 380);
  halo.addColorStop(0, "rgba(0,0,0,0.55)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 380, 0, Math.PI * 2);
  ctx.fill();
  const skin = ctx.createRadialGradient(-30, -50, 20, 0, 0, 220);
  skin.addColorStop(0, "#eee9de");
  skin.addColorStop(1, "#8f897b");
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, 150, 200, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(10,10,10,0.7)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(-130 + i * 20, -190);
    ctx.quadraticCurveTo(-140 + i * 22 + Math.sin(ageMs / 300 + i) * 4, -120, -120 + i * 20, -40);
    ctx.stroke();
  }
  ctx.fillStyle = "#050505";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 58, -34, 34, 46, sx * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d9d3c3";
    ctx.beginPath();
    ctx.arc(sx * 58 + 4, -30, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#050505";
  }
  ctx.beginPath();
  ctx.ellipse(0, 40, 14, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-70, 100);
  ctx.quadraticCurveTo(0, 190, 70, 100);
  ctx.quadraticCurveTo(0, 140, -70, 100);
  ctx.fill();
  ctx.fillStyle = "#e7e2d2";
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 12 - 4, 112 + Math.abs(i) * 1.2);
    ctx.lineTo(i * 12 + 4, 112 + Math.abs(i) * 1.2);
    ctx.lineTo(i * 12, 128 + Math.abs(i) * 0.4);
    ctx.fill();
  }
  ctx.restore();
};

/** A pale hand reaches in from the edge of the screen, grasps, and withdraws. */
export const handReach: EffectDraw = ({ ctx, w, h, progress, ageMs, seed, fx, fy }) => {
  const r = mulberry32(seed);
  const edge = Math.floor(r() * 4);
  const reach = smooth(envelope(progress, 0.3, 0.3) * 1.3);
  const grasp = smooth((progress - 0.45) / 0.15) * (1 - smooth((progress - 0.7) / 0.1));
  const along = 0.25 + (edge % 2 === 0 ? fx : fy) * 0.5;
  const base: [number, number, number] =
    edge === 0 ? [-0.0, along * h, 0] : edge === 1 ? [w, along * h, Math.PI] : edge === 2 ? [along * w, 0, Math.PI / 2] : [along * w, h, -Math.PI / 2];
  const len = Math.min(w, h) * 0.55 * reach;
  ctx.save();
  ctx.translate(base[0], base[1]);
  ctx.rotate(base[2]);
  const shake = Math.sin(ageMs / 90) * 1.5;
  ctx.translate(0, shake);
  ctx.fillStyle = "#c9bfae";
  ctx.strokeStyle = "#1f1b17";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-300, -34);
  ctx.lineTo(len, -26);
  ctx.lineTo(len, 26);
  ctx.lineTo(-300, 40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(len + 24, 0, 52, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const spread = (i - 2) * 0.32 * (1 - grasp * 0.8);
    const curl = grasp * 1.1;
    ctx.save();
    ctx.translate(len + 56, (i - 2) * 16);
    ctx.rotate(spread);
    for (let j = 0; j < 3; j++) {
      const segLen = (i === 0 ? 30 : 38) - j * 5;
      ctx.beginPath();
      ctx.roundRect(0, -6, segLen, 12, 6);
      ctx.fill();
      ctx.stroke();
      ctx.translate(segLen - 4, 0);
      ctx.rotate(curl * (0.5 + j * 0.3) * (i === 0 ? -1 : 1));
    }
    ctx.restore();
  }
  ctx.restore();
};

/** A creature lunges out of the screen toward the viewer. */
export const creatureLunge: EffectDraw = (env) => {
  const { w, h, progress, ageMs, seed } = env;
  const pick = ["frankenstein", "clown", "rat", "spider"][seed % 4];
  const a = envelope(progress, 0.06, 0.45);
  const scale = (pick === "frankenstein" || pick === "clown" ? 1.4 : 2) + 5.5 * easeIn(Math.min(1, progress / 0.7));
  vignette(env, 0.5 * a);
  drawSprite(env, pick, pick === "spider" || pick === "rat" ? "crawl" : "walk", ageMs, w / 2, h * 0.5, scale, a, pick === "spider" || pick === "rat" ? -Math.PI / 2 : 0);
};

export function clampProgress(p: number): number {
  return clamp01(p);
}
