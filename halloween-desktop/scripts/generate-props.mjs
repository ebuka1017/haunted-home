// Bakes selected KayKit Halloween Bits (CC0, 3D GLTF) into transparent 2D PNG props for the
// overlay, and composes the corner-launcher pumpkin group. Source pack path can be overridden
// with HALLOWEEN_BITS; defaults to the user's download. Run: pnpm props
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { renderGltf } from "./props/render-gltf.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.env.HALLOWEEN_BITS || "C:/Users/SGF/Downloads/KayKit_HalloweenBits_1.0_FREE/KayKit_HalloweenBits_1.0_FREE/Assets/gltf";
const outDir = path.join(here, "..", "src", "assets", "props");

if (!fs.existsSync(path.join(SRC, "pumpkin_orange_jackolantern.gltf"))) {
  console.error(`KayKit Halloween Bits not found at ${SRC}. Set HALLOWEEN_BITS to the Assets/gltf folder.`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// Props baked for the overlay (scenery) and the launcher (pumpkins).
const PROPS = [
  "pumpkin_orange_jackolantern",
  "pumpkin_yellow_jackolantern",
  "pumpkin_orange_small",
  "pumpkin_yellow_small",
  "gravestone",
  "grave_A",
  "skull",
  "bone_A",
  "ribcage",
  "coffin_decorated",
  "lantern_hanging",
  "tree_dead_medium",
  "crypt",
];

const rendered = {};
for (const name of PROPS) {
  const png = await renderGltf(path.join(SRC, `${name}.gltf`), { size: 256 });
  fs.writeFileSync(path.join(outDir, `${name}.png`), png);
  rendered[name] = await loadImage(png);
  console.log(`baked ${name}.png`);
}

// Compose the corner launcher: a cluster of jack-o'-lanterns with a soft glow.
const G = 240;
const canvas = createCanvas(G, G);
const ctx = canvas.getContext("2d");
const glow = ctx.createRadialGradient(G / 2, G * 0.56, 10, G / 2, G * 0.56, G * 0.5);
glow.addColorStop(0, "rgba(234,120,30,0.5)");
glow.addColorStop(1, "rgba(234,120,30,0)");
ctx.fillStyle = glow;
ctx.fillRect(0, 0, G, G);
const place = (img, cx, cy, w) => {
  const h = (img.height / img.width) * w;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
};
place(rendered.pumpkin_orange_small, G * 0.3, G * 0.66, 110);
place(rendered.pumpkin_yellow_small, G * 0.72, G * 0.64, 118);
place(rendered.pumpkin_orange_jackolantern, G * 0.5, G * 0.5, 168);
fs.writeFileSync(path.join(outDir, "pumpkin-group.png"), canvas.toBuffer("image/png"));
console.log("composed pumpkin-group.png");
