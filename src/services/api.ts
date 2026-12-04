import { invoke } from "@tauri-apps/api/core";
import type { Challenge, CreatureDefinition, EffectDefinition, GameStatus, KillEvent, Settings, StatsSummary, WeaponDef } from "@/types";

/** Thin typed wrappers over the Rust commands. All state lives in Rust. */
export const api = {
  getSettings: () => invoke<Settings>("get_settings"),
  getStatus: () => invoke<GameStatus>("get_status"),
  updateSettings: (patch: Partial<Settings>) => invoke<Settings>("update_settings", { patch }),
  setConsent: (intrusive: boolean, invasive: boolean) => invoke<Settings>("set_consent", { intrusive, invasive }),
  setPaused: (paused: boolean) => invoke<Settings>("set_paused", { paused }),
  getCreatures: () => invoke<CreatureDefinition[]>("get_creature_definitions"),
  setCreatureEnabled: (id: string, enabled: boolean) => invoke<void>("set_creature_enabled", { id, enabled }),
  setCreatureWeight: (id: string, weight: number) => invoke<void>("set_creature_weight", { id, weight }),
  summon: (id: string) => invoke<void>("summon_creature", { id }),
  getWeapons: () => invoke<WeaponDef[]>("get_weapons"),
  getEffects: () => invoke<EffectDefinition[]>("get_effects"),
  startHaunting: () => invoke<{ started: boolean; reason: string | null }>("start_haunting"),
  openDashboard: () => invoke<void>("open_dashboard"),
  launcherDragStart: () => invoke<void>("launcher_drag_start"),
  triggerScare: (kind?: string) => invoke<void>("trigger_scare", { kind: kind ?? null }),
  restartOverlay: () => invoke<void>("restart_overlay"),
  suspendHotkeys: () => invoke<void>("suspend_hotkeys"),
  resumeHotkeys: () => invoke<void>("resume_hotkeys"),
  getStats: () => invoke<StatsSummary>("get_stats"),
  getChallenges: () => invoke<Challenge[]>("get_challenges"),
  getRecentKills: (limit = 10) => invoke<KillEvent[]>("get_recent_kills", { limit }),
  resetStatistics: () => invoke<void>("reset_statistics"),
};

export function errorMessage(e: unknown): string {
  return typeof e === "string" ? e : e instanceof Error ? e.message : JSON.stringify(e);
}
