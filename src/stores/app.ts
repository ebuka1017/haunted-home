import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { api, errorMessage } from "@/services/api";
import type { CreatureDefinition, EffectDefinition, GameStatus, Settings, WeaponDef } from "@/types";

export type Page = "dashboard" | "desktop" | "creatures" | "arsenal" | "statistics" | "workshop" | "settings";

interface AppState {
  page: Page;
  ready: boolean;
  settings: Settings | null;
  status: GameStatus | null;
  creatures: CreatureDefinition[];
  weapons: WeaponDef[];
  effects: EffectDefinition[];
  error: string | null;
  setPage: (p: Page) => void;
  clearError: () => void;
  init: () => Promise<() => void>;
  refreshStatus: () => Promise<void>;
  refreshCreatures: () => Promise<void>;
  patch: (p: Partial<Settings>) => Promise<boolean>;
  setConsent: (intrusive: boolean, invasive: boolean) => Promise<void>;
  setPaused: (paused: boolean) => Promise<void>;
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
}

export const useApp = create<AppState>((set, get) => ({
  page: "dashboard",
  ready: false,
  settings: null,
  status: null,
  creatures: [],
  weapons: [],
  effects: [],
  error: null,

  setPage: (page) => set({ page }),
  clearError: () => set({ error: null }),

  run: async (fn) => {
    try {
      return await fn();
    } catch (e) {
      set({ error: errorMessage(e) });
      return undefined;
    }
  },

  refreshStatus: async () => {
    const status = await get().run(api.getStatus);
    if (status) set({ status });
  },

  refreshCreatures: async () => {
    const creatures = await get().run(api.getCreatures);
    if (creatures) set({ creatures });
  },

  patch: async (p) => {
    const next = await get().run(() => api.updateSettings(p));
    if (next) {
      set({ settings: next });
      void get().refreshStatus();
    }
    return !!next;
  },

  setConsent: async (intrusive, invasive) => {
    const next = await get().run(() => api.setConsent(intrusive, invasive));
    if (next) set({ settings: next });
    void get().refreshStatus();
  },

  setPaused: async (paused) => {
    const next = await get().run(() => api.setPaused(paused));
    if (next) set({ settings: next });
    void get().refreshStatus();
  },

  init: async () => {
    const [settings, status, creatures, weapons, effects] = await Promise.all([api.getSettings(), api.getStatus(), api.getCreatures(), api.getWeapons(), api.getEffects()]);
    set({ settings, status, creatures, weapons, effects, ready: true });
    const subs = await Promise.all([
      listen<Settings>("settings-changed", (e) => {
        set({ settings: e.payload });
        void get().refreshStatus();
      }),
      listen("creatures-changed", () => void get().refreshCreatures()),
      listen<Page>("navigate", (e) => set({ page: e.payload })),
    ]);
    // The status (active creatures, lifetime kills) changes on its own; poll lightly while the
    // dashboard window is visible.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void get().refreshStatus();
    }, 1500);
    return () => {
      subs.forEach((u) => u());
      window.clearInterval(timer);
    };
  },
}));
