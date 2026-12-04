import { createCanvas, loadImage, type SKRSContext2D } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { EFFECT_DRAWERS } from "./index";
import type { EffectEnv, LoadedSheet } from "./util";

// The Rust catalogue is the source of truth for durations; mirror the ids and durations
// here so the renderer is tested against the same effects (kept in sync by a Rust test that
// asserts the id set).
const EFFECTS: { id: string; durationMs: number; group: string }[] = [
  { id: "blood_drops", durationMs: 9000, group: "blood" },
  { id: "blood_splash", durationMs: 4500, group: "blood" },
  { id: "handprints", durationMs: 9000, group: "blood" },
  { id: "blood_drip_edges", durationMs: 12000, group: "blood" },
  { id: "spider_drop", durationMs: 2600, group: "jumpscare" },
  { id: "ghost_rush", durationMs: 1800, group: "jumpscare" },
  { id: "face", durationMs: 1300, group: "jumpscare" },
  { id: "hand_reach", durationMs: 3200, group: "jumpscare" },
  { id: "creature_lunge", durationMs: 1500, group: "jumpscare" },
  { id: "screen_shake", durationMs: 1400, group: "environmental" },
  { id: "fog", durationMs: 16000, group: "environmental" },
  { id: "particles", durationMs: 14000, group: "environmental" },
  { id: "bats", durationMs: 6000, group: "environmental" },
  { id: "shadows", durationMs: 4200, group: "environmental" },
  { id: "graveyard", durationMs: 11000, group: "environmental" },
  { id: "writing", durationMs: 6500, group: "message" },
];

const W = 480;
const H = 270;
const sprites = new Map<string, LoadedSheet>();
const props = new Map<string, CanvasImageSource>();

beforeAll(async () => {
  // Baked scenery props, so prop-based effects are sampled with their real artwork.
  const propDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../assets/props");
  for (const file of fs.existsSync(propDir) ? fs.readdirSync(propDir) : []) {
    if (file.endsWith(".png")) props.set(file.replace(/\.png$/, ""), (await loadImage(path.join(propDir, file))) as unknown as CanvasImageSource);
  }
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../assets/creatures");
  for (const id of ["spider", "ghost", "frankenstein", "clown", "rat", "cockroach"]) {
    const png = path.join(dir, `${id}.png`);
    const meta = path.join(dir, `${id}.json`);
    if (!fs.existsSync(png)) continue;
    const image = (await loadImage(png)) as unknown as CanvasImageSource;
    const m = JSON.parse(fs.readFileSync(meta, "utf8"));
    sprites.set(id, { image, meta: { frameWidth: m.frameWidth, frameHeight: m.frameHeight, animations: m.animations } });
  }
});

/** Mean premultiplied luminance (0..255) of the whole frame, i.e. the overlay's own light
 * contribution over a black desktop — the worst case for a bright flash. */
function frameLuminance(ctx: SKRSContext2D): number {
  const { data } = ctx.getImageData(0, 0, W, H);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) * a;
  }
  return sum / (W * H);
}

/**
 * Count flashes in a luminance series. A flash onset is an upward crossing of the
 * mid-level after the signal has dropped to a dark state, where the peak-to-trough swing is
 * at least 10% of the full observed range. Returns flashes per second.
 */
function flashesPerSecond(series: number[], durationMs: number): number {
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min;
  // A near-constant or very dim effect cannot flash.
  if (range < 2) return 0;
  const high = min + range * 0.6;
  const low = min + range * 0.3;
  const minSwing = Math.max(2, max * 0.1); // ~10% relative luminance
  let onsets = 0;
  let armed = true; // armed once we have seen a dark state
  let troughSinceArmed = series[0];
  for (const v of series) {
    if (v < low) {
      armed = true;
      troughSinceArmed = Math.min(troughSinceArmed, v);
    }
    if (armed && v > high && v - troughSinceArmed >= minSwing) {
      onsets += 1;
      armed = false;
      troughSinceArmed = v;
    }
  }
  return onsets / (durationMs / 1000);
}

describe("photosensitivity: no effect flashes more than 3 times per second", () => {
  it("covers every effect that has a renderer", () => {
    const drawable = EFFECTS.filter((e) => EFFECT_DRAWERS[e.id]);
    // Only screen_shake has no draw function (it is a transform), so all others are covered.
    expect(drawable.length).toBe(EFFECTS.length - 1);
    // Every registered renderer must be sampled here, so a new effect can't skip the test.
    for (const id of Object.keys(EFFECT_DRAWERS)) expect(EFFECTS.some((e) => e.id === id), `${id} is not in the photosensitivity list`).toBe(true);
  });

  it("prop-based effects are drawn with their real artwork", () => {
    expect(props.has("gravestone") && props.has("tree_dead_medium")).toBe(true);
  });

  for (const eff of EFFECTS) {
    const draw = EFFECT_DRAWERS[eff.id];
    if (!draw) continue;
    it(`${eff.id} stays within the flash budget`, () => {
      const canvas = createCanvas(W, H);
      const ctx = canvas.getContext("2d");
      const series: number[] = [];
      const stepMs = 1000 / 60;
      for (let ageMs = 0; ageMs <= eff.durationMs; ageMs += stepMs) {
        ctx.clearRect(0, 0, W, H);
        const env: EffectEnv = {
          ctx: ctx as unknown as CanvasRenderingContext2D,
          w: W,
          h: H,
          progress: Math.min(1, ageMs / eff.durationMs),
          ageMs,
          durationMs: eff.durationMs,
          seed: 1234,
          fx: 0.5,
          fy: 0.45,
          sprites: (id) => sprites.get(id),
          props: (name) => props.get(name),
        };
        draw(env);
        series.push(frameLuminance(ctx as unknown as SKRSContext2D));
      }
      const rate = flashesPerSecond(series, eff.durationMs);
      expect(rate, `${eff.id} flashed ${rate.toFixed(2)}/s`).toBeLessThanOrEqual(3);
    });
  }
});
