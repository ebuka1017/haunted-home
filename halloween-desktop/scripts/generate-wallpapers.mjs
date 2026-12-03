// Procedural Halloween wallpapers bundled with the app (1920x1080 PNG).
// Run: node scripts/generate-wallpapers.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "resources", "wallpapers");
fs.mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function save(name, draw) {
  const c = createCanvas(W, H);
  draw(c.getContext("2d"));
  fs.writeFileSync(path.join(outDir, `${name}.png`), c.toBuffer("image/png"));
  console.log(`wrote ${name}.png`);
}

function stars(ctx, seed, count) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.3 + r() * 0.7;
    ctx.fillStyle = "#e8e8ff";
    ctx.beginPath();
    ctx.arc(r() * W, r() * H * 0.7, r() * 1.4 + 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

save("blood-moon", (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1a0406");
  g.addColorStop(0.6, "#2a0810");
  g.addColorStop(1, "#070205");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  stars(ctx, 11, 220);
  // Moon.
  const mx = W * 0.72;
  const my = H * 0.3;
  const glow = ctx.createRadialGradient(mx, my, 40, mx, my, 420);
  glow.addColorStop(0, "rgba(200,40,30,0.5)");
  glow.addColorStop(1, "rgba(200,40,30,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const moon = ctx.createRadialGradient(mx - 40, my - 40, 20, mx, my, 180);
  moon.addColorStop(0, "#d9483b");
  moon.addColorStop(1, "#8f2016");
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(mx, my, 160, 0, TAU);
  ctx.fill();
  // Craters.
  const r = rng(5);
  ctx.fillStyle = "rgba(90,18,12,0.5)";
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU;
    const d = r() * 130;
    ctx.beginPath();
    ctx.arc(mx + Math.cos(a) * d, my + Math.sin(a) * d, 6 + r() * 20, 0, TAU);
    ctx.fill();
  }
  // Hills silhouette.
  ctx.fillStyle = "#050103";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 160 - Math.sin(x * 0.004) * 90 - Math.sin(x * 0.013) * 40);
  ctx.lineTo(W, H);
  ctx.fill();
});

save("haunted-hill", (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b1022");
  g.addColorStop(0.7, "#161033");
  g.addColorStop(1, "#05030a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  stars(ctx, 7, 300);
  const mx = W * 0.28;
  const my = H * 0.26;
  const moon = ctx.createRadialGradient(mx, my, 20, mx, my, 150);
  moon.addColorStop(0, "#f3efd0");
  moon.addColorStop(1, "#b9b48c");
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(mx, my, 120, 0, TAU);
  ctx.fill();
  // House on a hill.
  ctx.fillStyle = "#040308";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 30) ctx.lineTo(x, H - 150 - Math.pow(Math.sin(x * 0.0016 + 1), 2) * 260);
  ctx.lineTo(W, H);
  ctx.fill();
  const hx = W * 0.6;
  const hy = H * 0.52;
  ctx.fillStyle = "#07040c";
  ctx.fillRect(hx, hy, 220, 180);
  ctx.beginPath();
  ctx.moveTo(hx - 20, hy);
  ctx.lineTo(hx + 110, hy - 90);
  ctx.lineTo(hx + 240, hy);
  ctx.fill();
  ctx.fillStyle = "#e9a73c";
  ctx.fillRect(hx + 40, hy + 50, 34, 40);
  ctx.fillRect(hx + 140, hy + 50, 34, 40);
  ctx.fillStyle = "#1a1206";
  ctx.fillRect(hx + 52, hy + 50, 10, 40);
  ctx.fillRect(hx + 152, hy + 50, 10, 40);
});

save("cobweb", (ctx) => {
  ctx.fillStyle = "#0a0a0d";
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.7);
  grad.addColorStop(0, "#15151b");
  grad.addColorStop(1, "#070709");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Webs in the corners.
  const corners = [
    [0, 0, 1, 1],
    [W, 0, -1, 1],
    [0, H, 1, -1],
    [W, H, -1, -1],
  ];
  ctx.strokeStyle = "rgba(200,205,220,0.18)";
  ctx.lineWidth = 1.2;
  for (const [cx, cy, sx, sy] of corners) {
    const spokes = 9;
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * (TAU / 4);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + sx * Math.cos(a) * 620, cy + sy * Math.sin(a) * 620);
      ctx.stroke();
    }
    for (let ring = 1; ring <= 10; ring++) {
      const rad = ring * 58;
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * (TAU / 4);
        const x = cx + sx * Math.cos(a) * rad;
        const y = cy + sy * Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
});
