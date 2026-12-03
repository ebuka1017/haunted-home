// Draws the app icon (1024x1024): the jack-o'-lantern on a dark rounded tile with a glow.
// Then run `pnpm tauri icon src-tauri/icons/source.png` to regenerate every derived size
// (window, taskbar, installer and the system-tray icon all come from this).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { pumpkin } from "./art/draw-art.mjs";

const N = 1024;
const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "icons");
fs.mkdirSync(outDir, { recursive: true });

const c = createCanvas(N, N);
const ctx = c.getContext("2d");

// Rounded-tile background with a dark radial gradient.
const r = 200;
ctx.beginPath();
ctx.moveTo(r, 0);
ctx.arcTo(N, 0, N, N, r);
ctx.arcTo(N, N, 0, N, r);
ctx.arcTo(0, N, 0, 0, r);
ctx.arcTo(0, 0, N, 0, r);
ctx.closePath();
ctx.clip();

const bg = ctx.createRadialGradient(N / 2, N * 0.42, 60, N / 2, N / 2, N * 0.75);
bg.addColorStop(0, "#2a1206");
bg.addColorStop(0.5, "#160a12");
bg.addColorStop(1, "#0a0a0d");
ctx.fillStyle = bg;
ctx.fillRect(0, 0, N, N);

// A few faint stars for atmosphere.
let s = 12345;
const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
ctx.fillStyle = "rgba(255,240,220,0.5)";
for (let i = 0; i < 40; i++) {
  ctx.globalAlpha = 0.15 + rand() * 0.4;
  ctx.beginPath();
  ctx.arc(rand() * N, rand() * N * 0.8, rand() * 3 + 1, 0, Math.PI * 2);
  ctx.fill();
}
ctx.globalAlpha = 1;

// The pumpkin art is authored in a 256 space centred near (128,134); scale it up to fill.
const scale = 3.05;
ctx.save();
ctx.translate(N / 2 - 128 * scale, N / 2 + 20 - 134 * scale);
ctx.scale(scale, scale);
pumpkin(ctx);
ctx.restore();

const file = path.join(outDir, "source.png");
fs.writeFileSync(file, c.toBuffer("image/png"));
console.log(`wrote ${file}`);
