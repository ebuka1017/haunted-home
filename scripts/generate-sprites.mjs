// Generates the built-in creature sprite sheets (PNG) and animation metadata (JSON).
// Layout per sheet (16 frames, 128x128, one row): idle 0-3, move 4-9, death 10-15.
// Run: pnpm sprites
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { CREATURES, FRAME } from "./sprites/draw.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "src", "assets", "creatures");
fs.mkdirSync(outDir, { recursive: true });

const FRAMES = 16;
const MOVE_NAME = { spider: "crawl", cockroach: "crawl", rat: "crawl", ghost: "float", frankenstein: "walk", clown: "walk" };
const MOVE_FPS = { spider: 14, cockroach: 18, rat: 16, ghost: 8, frankenstein: 8, clown: 8 };

for (const [id, draw] of Object.entries(CREATURES)) {
  const canvas = createCanvas(FRAME * FRAMES, FRAME);
  const ctx = canvas.getContext("2d");
  for (let i = 0; i < FRAMES; i++) {
    ctx.save();
    ctx.translate(i * FRAME, 0);
    ctx.beginPath();
    ctx.rect(0, 0, FRAME, FRAME);
    ctx.clip();
    if (i < 4) draw(ctx, "idle", i / 4);
    else if (i < 10) draw(ctx, "move", (i - 4) / 6);
    else draw(ctx, "death", (i - 10) / 5);
    ctx.restore();
  }
  fs.writeFileSync(path.join(outDir, `${id}.png`), canvas.toBuffer("image/png"));
  const meta = {
    id,
    sprite: `${id}.png`,
    frameWidth: FRAME,
    frameHeight: FRAME,
    animations: {
      idle: { frames: [0, 1, 2, 3], fps: 6, loop: true },
      [MOVE_NAME[id]]: { frames: [4, 5, 6, 7, 8, 9], fps: MOVE_FPS[id], loop: true },
      death: { frames: [10, 11, 12, 13, 14, 15], fps: 12, loop: false },
    },
  };
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(meta, null, 2) + "\n");
  console.log(`wrote ${id}.png + ${id}.json`);
}
