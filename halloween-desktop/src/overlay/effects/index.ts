import { fog, particles, bats, shadows } from "./ambient";
import { bloodDrops, bloodSplash, handprints, bloodDripEdges } from "./blood";
import { spiderDrop, ghostRush, face, handReach, creatureLunge } from "./scares";
import { graveyard } from "./graveyard";
import { writing } from "./writing";
import type { EffectDraw } from "./util";

/** Draw functions keyed by effect id (must match the ids in src-tauri/src/game/effects.rs). */
export const EFFECT_DRAWERS: Record<string, EffectDraw> = {
  blood_drops: bloodDrops,
  blood_splash: bloodSplash,
  handprints,
  blood_drip_edges: bloodDripEdges,
  spider_drop: spiderDrop,
  ghost_rush: ghostRush,
  face,
  hand_reach: handReach,
  creature_lunge: creatureLunge,
  fog,
  particles,
  bats,
  shadows,
  graveyard,
  writing,
  // screen_shake is a transform applied by the renderer (see shakeOffset).
};

/** Back-to-front draw order by group. */
export const EFFECT_LAYER: Record<string, number> = {
  fog: 0,
  particles: 0,
  shadows: 1,
  bats: 1,
  graveyard: 1,
  blood_drops: 2,
  blood_splash: 2,
  handprints: 2,
  blood_drip_edges: 2,
  spider_drop: 4,
  hand_reach: 4,
  ghost_rush: 5,
  face: 5,
  creature_lunge: 5,
  writing: 6,
};

export { shakeOffset } from "./ambient";
