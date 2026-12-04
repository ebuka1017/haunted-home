/**
 * Shared domain types. They mirror src-tauri/src/game/entity.rs (camelCase over IPC).
 * The Rust runtime owns all game state; the frontend only renders snapshots of it.
 */

export type CreatureState = "spawning" | "idle" | "walking" | "crawling" | "floating" | "attacking" | "dying";
export type CreatureCategory = "spider" | "cockroach" | "ghost" | "frankenstein" | "rat" | "clown" | "zombie" | "doll" | "monster" | "other";
export type MovementType = "spider" | "cockroach" | "ghost" | "frankenstein" | "clown" | "static";
export type Intensity = "low" | "medium" | "high";
export type TargetingMode = "precise" | "auto";
export type ShotOutcome = "miss" | "hit" | "kill" | "fizzle";

export interface AnimationDef {
  /** Frame indices into the sprite sheet (row-major). */
  frames: number[];
  fps: number;
  loop: boolean;
}

/** Sprite sheet metadata (see spec section 13). */
export interface AnimationMetadata {
  id?: string;
  name?: string;
  sprite?: string;
  frameWidth: number;
  frameHeight: number;
  animations: Record<string, AnimationDef>;
}

export interface CreatureDefinition {
  id: string;
  name: string;
  category: CreatureCategory;
  sprite: string;
  frameWidth: number;
  frameHeight: number;
  animations: Record<string, AnimationDef>;
  behaviour: string;
  enabled: boolean;
  isCustom: boolean;
  spawnWeight: number;
  health: number;
  hitbox: { width: number; height: number };
  displayScale: number;
  movementType: MovementType;
  movementSpeed: number;
  spawnAnimation: string;
  deathAnimation: string;
  /** `builtin:<name>` for bundled sheets, `asset:<id>` for Workshop imports. */
  assetPath: string;
  unlockKills: number;
}

export interface Hitbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CreatureInstance {
  id: string;
  definitionId: string;
  displayId: number;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  angle: number;
  alpha: number;
  flip: boolean;
  health: number;
  state: CreatureState;
  currentAnimation: string;
  stateAgeMs: number;
  spawnAgeMs: number;
  hitbox: Hitbox;
  tethered: boolean;
  tetherY: number;
}

export interface ActiveEffect {
  id: string;
  kind: string;
  displayId: number;
  ageMs: number;
  durationMs: number;
  seed: number;
  fx: number;
  fy: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  animation: string;
  cooldownMs: number;
  targetCategories: CreatureCategory[];
  damage: number;
  sound: string;
  description: string;
  unlockKills: number;
}

export interface KillEvent {
  id: string;
  creatureId: string;
  creatureName: string;
  weaponId: string;
  killedAt: string;
  displayId: string;
}

export interface ShotEvent {
  displayId: number;
  weaponId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  outcome: ShotOutcome;
  creatureId: string | null;
  definitionId: string | null;
  category: CreatureCategory | null;
  combo: number;
  streak: number;
  unlocked: string[];
}

/** Photosensitivity: maxFlashRate is hard-capped at 3 flashes/second, no area exemption. */
export interface EffectDefinition {
  id: string;
  name: string;
  group: "blood" | "jumpscare" | "environmental" | "message";
  weight: number;
  cooldownSec: number;
  durationMs: number;
  maxFlashRate: number;
  flashArea: number;
  motionHeavy: boolean;
}

export interface GameSnapshot {
  tick: number;
  tickTime: number;
  creatures: CreatureInstance[];
  effects: ActiveEffect[];
  activeCreatureCount: number;
  paused: boolean;
  reducedMotion: boolean;
  intensity: Intensity;
}

export interface GameStatus {
  overlayActive: boolean;
  suspendReason: string | null;
  paused: boolean;
  intensity: Intensity;
  activeCreatureCount: number;
  lifetimeKills: number;
  locked: boolean;
  suspendedFullscreen: boolean;
  quietHours: boolean;
  displayCount: number;
  shortcut: string;
  shortcutRegistered: boolean;
  panicShortcut: string;
  panicRegistered: boolean;
  appearanceActive: boolean;
}

export interface Settings {
  intensity: Intensity;
  paused: boolean;
  overlayEnabled: boolean;
  activeWeaponId: string;
  targeting: TargetingMode;
  killShortcut: string;
  panicShortcut: string;
  audio: boolean;
  audioVolume: number;
  themeMusic: boolean;
  themeMusicVolume: number;
  reducedMotion: boolean;
  autostart: boolean;
  multiMonitor: boolean;
  acceptedIntrusive: boolean;
  acceptedInvasive: boolean;
  spawnMinIntervalSec: number;
  spawnMaxIntervalSec: number;
  maxSimultaneous: number;
  maxSupported: number;
  randomEventCooldownSec: number;
  effectsEnabled: Record<string, boolean>;
  windowAware: boolean;
  hideOnFullscreen: boolean;
  hideFromCapture: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  progressionEnabled: boolean;
  cornerLauncher: boolean;
  /** 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right. */
  launcherCorner: number;
  /** Index in the left-to-right monitor list; -1 is the primary monitor. */
  launcherMonitor: number;
  reskinEnabled: boolean;
  reskinWallpaper: boolean;
  reskinSystemColors: boolean;
  reskinColorFilter: boolean;
  invasiveSurfaceDrawing: boolean;
  wallpaperId: string | null;
}

export interface NamedCount {
  id: string;
  name: string;
  count: number;
}

export interface PeriodRecord {
  period: string;
  count: number;
}

export interface StatsSummary {
  today: number;
  thisWeek: number;
  thisMonth: number;
  lifetime: number;
  mostKilled: NamedCount | null;
  mostEffectiveWeapon: NamedCount | null;
  favoriteWeapon: NamedCount | null;
  longestStreak: number;
  bestDay: PeriodRecord | null;
  bestWeek: PeriodRecord | null;
  totalEncounters: number;
  totalShots: number;
  shotsOnTarget: number;
  accuracy: number | null;
  creatureBreakdown: NamedCount[];
  creatureDetail: NamedCount[];
  weaponBreakdown: NamedCount[];
}

export interface Challenge {
  id: string;
  title: string;
  target: number;
  progress: number;
  done: boolean;
}
