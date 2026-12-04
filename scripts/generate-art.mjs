// Renders the UI illustrations to PNGs (2x = 256px) in src/assets/ui/.
// Run: pnpm art
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { ART, ART_SIZE } from "./art/draw-art.mjs";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "assets", "ui");
fs.mkdirSync(outDir, { recursive: true });

for (const [name, draw] of Object.entries(ART)) {
  const canvas = createCanvas(ART_SIZE, ART_SIZE);
  draw(canvas.getContext("2d"));
  fs.writeFileSync(path.join(outDir, `${name}.png`), canvas.toBuffer("image/png"));
  console.log(`wrote ${name}.png`);
}
