import { clamp01, easeIn, easeOut, mulberry32, smooth, type EffectDraw } from "./util";

/** Props that can rise, with their width relative to the screen's shorter side. */
const POOL: { name: string; size: number }[] = [
  { name: "gravestone", size: 0.24 },
  { name: "grave_A", size: 0.27 },
  { name: "skull", size: 0.14 },
  { name: "bone_A", size: 0.12 },
  { name: "ribcage", size: 0.17 },
  { name: "coffin_decorated", size: 0.29 },
  { name: "lantern_hanging", size: 0.15 },
];

/**
 * A graveyard rises from the bottom of the screen: gravestones, a coffin, skulls and bones
 * climb out of creeping fog between two dead trees, linger, then sink back down. Movement
 * and opacity change smoothly and only once each way, so it never flashes.
 */
export const graveyard: EffectDraw = ({ ctx, w, h, progress, ageMs, seed, props }) => {
  if (!props("gravestone")) return; // props still loading
  const r = mulberry32(seed);
  const unit = Math.min(w, h);
  const rise = (delay: number) => (progress < 0.8 ? easeOut((progress - delay) / 0.2) : 1 - easeIn((progress - 0.8) / 0.2));
  const fade = smooth(progress / 0.12) * (1 - smooth((progress - 0.86) / 0.14));
  if (fade <= 0.01) return;

  ctx.save();
  // Darken the bottom of the screen so the scene reads on any wallpaper.
  const ground = ctx.createLinearGradient(0, h * 0.55, 0, h);
  ground.addColorStop(0, "rgba(0,0,0,0)");
  ground.addColorStop(1, `rgba(4,2,8,${0.55 * fade})`);
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  const draw = (name: string, cx: number, width: number, lift: number, alpha: number) => {
    const img = props(name) as { width: number; height: number } | undefined;
    if (!img) return;
    const height = (img.height / img.width) * width;
    const sunk = height * 0.95 * (1 - lift);
    ctx.globalAlpha = alpha;
    ctx.drawImage(img as CanvasImageSource, cx - width / 2, h - height * 0.82 + sunk, width, height);
  };

  // Dead trees frame the scene at both sides.
  const treeW = unit * 0.62;
  draw("tree_dead_medium", w * 0.07, treeW, rise(0), fade * 0.95);
  draw("tree_dead_medium", w * 0.93, treeW * 0.9, rise(0.05), fade * 0.95);

  // A row of distinct graves and remains, shuffled from the seed, with a little stagger.
  const order = POOL.map((p) => ({ p, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.p);
  const count = 5;
  for (let i = 0; i < count; i++) {
    const item = order[i];
    const x = w * (0.2 + (0.6 * (i + 0.5)) / count + (r() - 0.5) * 0.04);
    const width = unit * item.size * (0.9 + r() * 0.2);
    draw(item.name, x, width, rise(0.03 + r() * 0.12), fade);
  }

  // Lantern glow: a slow, steady breath of warm light (no flicker).
  const glowA = 0.18 * fade * clamp01(rise(0.1)) * (0.85 + 0.15 * Math.sin(ageMs / 900));
  const gx = w * (0.3 + r() * 0.4);
  const glow = ctx.createRadialGradient(gx, h * 0.9, 0, gx, h * 0.9, unit * 0.3);
  glow.addColorStop(0, `rgba(251,146,60,${glowA})`);
  glow.addColorStop(1, "rgba(251,146,60,0)");
  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.fillRect(0, h * 0.5, w, h * 0.5);

  // Creeping fog in front of everything, drifting sideways.
  for (let i = 0; i < 5; i++) {
    const fx = ((r() + (ageMs / 40000) * (i % 2 ? 1 : -1)) % 1.2) * w;
    const fy = h * (0.88 + r() * 0.12);
    const rad = unit * (0.35 + r() * 0.25);
    const fog = ctx.createRadialGradient(fx, fy, 0, fx, fy, rad);
    fog.addColorStop(0, `rgba(200,210,220,${0.2 * fade})`);
    fog.addColorStop(1, "rgba(200,210,220,0)");
    ctx.fillStyle = fog;
    ctx.fillRect(fx - rad, fy - rad, rad * 2, rad * 2);
  }
  ctx.restore();
};
