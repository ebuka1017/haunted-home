---
inclusion: always
---

# Project structure

The game is the repo root. `agent-skills/` holds copies of the `.kiro/skills` skills for other
AI coding tools. It is not part of the app; leave it alone.

## Top level

```
./
├── src/                     # React frontend (dashboard + overlay)
├── src-tauri/               # Rust backend
├── scripts/                 # dev-only asset generators (@napi-rs/canvas)
├── .kiro/                   # Kiro specs, steering, hooks and skills
├── agent-skills/            # the same skills for other AI coding tools (not used by the app)
├── package.json  vite.config.ts  tailwind.config.js  vitest.config.ts
├── pnpm-workspace.yaml      # allowBuilds: esbuild
└── README.md  LICENSE
```

## Frontend (`src/`)

- `main.tsx` — entry. Routes to the **overlay** when `window.__HD_OVERLAY__` is set, to the
  **launcher** (`launcher/Launcher.tsx`) when `window.__HD_LAUNCHER__` is set (both injected by
  Rust), otherwise to the **dashboard** `App`.
- `App.tsx` — dashboard shell: nav, routed pages, the top-bar `ThemeMusic`, consent gate.
- `app/` — one folder per page: `dashboard/`, `desktop/`, `creatures/`, `arsenal/`,
  `statistics/`, `workshop/`, `settings/`, plus `Consent.tsx` (first-run onboarding).
- `overlay/` — the rendering engine (no game logic):
  - `Overlay.tsx` (per-monitor canvas + event wiring), `CanvasRenderer.ts` (one rAF loop),
    `SpriteAnimator.ts`, `SnapshotBuffer.ts` (interpolation), `ParticleRenderer.ts`,
    `weaponFx.ts`, `audio.ts`, `sprites.ts`, and `effects/` (one pure draw fn per effect +
    `index.ts` registry + `photosensitivity.test.ts`).
- `components/` — shared UI: `ui.tsx` (Card/Button/Toggle/Segmented/Stat/Bar/Notice),
  `art.tsx`, `SpritePreview.tsx`, `ShortcutRecorder.tsx`, `KillMethodPicker.tsx`, `ThemeMusic.tsx`.
- `services/` — `api.ts` (typed Tauri command wrappers; the only place `invoke` is called) and
  `shortcuts.ts` (accelerator parsing/formatting, pure + unit-tested).
- `stores/app.ts` — Zustand store (settings, status, page, creatures/weapons/effects, events).
- `types/index.ts` — the TS mirror of the Rust types. Keep in sync with `game/entity.rs`.
- `assets/` — `creatures/` (generated sheets + json), `ui/` (illustrations), `music/` (bundled
  theme MP3s, played as a looping playlist), `props/` (KayKit Halloween Bits, CC0, baked from 3D
  by `scripts/props/render-gltf.mjs`; see `props/LICENSE.txt`), plus `weapons/ effects/ sounds/
  wallpapers/`.

## Backend (`src-tauri/src/`)

- `lib.rs` — Tauri builder: plugins (single-instance, autostart, global-shortcut, dialog),
  the `invoke_handler` command list, window-close-to-tray, `--restore-appearance` handling.
- `commands.rs` — thin command layer. Validates input, calls `runtime`, emits events. No logic.
- `runtime.rs` — the one ~30 Hz game loop and all live state (`RuntimeState` behind a `Mutex`):
  spawning, effects scheduling, combat (`fire`), suspend reasons, OS polling.
- `database.rs` — rusqlite connection + settings load/save + seeding + queries. Migrations in
  `migrations/` run on startup (`user_version`).
- `overlay.rs` — per-monitor overlay window create/destroy/sync; `restart`; the pumpkin
  **launcher** window (corner placement from the monitor work area, OS drag + snap-to-corner);
  `BROWSER_ARGS` shared by every window.
- `shortcut.rs` — global hotkey register/parse, reserved-combo list, resilient fallback.
- `tray.rs` — system tray menu (incl. always-available "Restore my desktop").
- `appearance.rs` / `appearance_commands.rs` — Windows reskin (disk-first backup, restore).
- `workshop.rs` — sprite import validation/re-encode + custom creature save/delete.
- `platform/{mod,windows,macos}.rs` — cursor position, monitor enumeration, window edges
  (for window-aware creatures), lock/fullscreen detection, behind `mod.rs` re-exports.
- `game/`
  - `entity.rs` — all shared domain types + `Settings` (mirror of `types/index.ts`).
  - `engine.rs` — authoritative entity list, movement tick, collision, `shoot`/`shoot_auto`.
  - `movement.rs` — the `Behavior` trait + one impl per movement type.
  - `scheduler.rs` — weighted/capped/intensity creature spawning.
  - `effects.rs` — effect catalogue + independent scheduler + the 3-flash validator.
  - `weapons.rs` — weapon registry + cooldowns.
  - `statistics.rs` — SQLite-backed, timezone/DST-aware aggregates.
  - `challenges.rs` — daily challenges (persisted per local day).
  - `definitions.rs` — built-in creatures (seeded).

## How to add things (follow the existing pattern)

- **A creature:** add a sprite drawer in `scripts/sprites/draw.mjs`, run `pnpm sprites`, add a
  `CreatureDefinition` in `game/definitions.rs` (it seeds into the DB). Movement reuses an
  existing `MovementType`; a genuinely new motion gets a new `Behavior` impl in `movement.rs`.
- **A weapon:** add to `builtin_weapons()` in `game/weapons.rs` and a visual in
  `overlay/weaponFx.ts`. Set `target_categories` for creature-specific weapons.
- **An effect:** add the definition in `game/effects.rs` (declare `max_flash_rate` ≤ 3), add a
  pure draw fn in `overlay/effects/` and register it in `effects/index.ts`. The
  photosensitivity test picks it up automatically.
- **A command:** add the Rust fn in `commands.rs`, register it in `lib.rs` `invoke_handler`,
  and add a typed wrapper in `services/api.ts`. Never call `invoke` outside `api.ts`.
- **A setting:** add the field to `game/entity.rs` `Settings` (+ `Default`) and the TS mirror in
  `types/index.ts`. `#[serde(default)]` on the struct keeps old saved settings loading.
