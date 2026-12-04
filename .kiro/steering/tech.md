---
inclusion: always
---

# Tech stack & conventions

All commands run from `halloween-desktop/`.

## Stack

- **Shell:** Tauri 2 (Rust). Two window kinds: `main` (dashboard) and `overlay-<id>` (one per
  monitor, transparent + click-through).
- **Frontend:** React 18 + TypeScript, Vite 5, Tailwind CSS 3, Zustand, lucide-react. Canvas 2D
  for all overlay rendering. Web Audio (synthesized) for weapon/effect sounds; bundled MP3s for
  theme music.
- **Backend:** Rust. `rusqlite` with the bundled SQLite feature. `chrono` + `chrono-tz`,
  `rand`, `uuid`, `image` (png only), `windows` crate for Win32.
- **Assets:** procedurally generated PNGs via `@napi-rs/canvas` (dev-only). Nothing is drawn at
  runtime from external art.

## Commands

```
pnpm install            # deps (pnpm only; esbuild is allow-listed in pnpm-workspace.yaml)
pnpm tauri dev          # run the app (dev)
pnpm build              # tsc + vite build (frontend bundle)
pnpm tauri build        # release binary + installers
pnpm test               # Vitest (frontend)
pnpm sprites            # regenerate creature sprite sheets
pnpm art                # regenerate UI illustrations
pnpm wallpapers         # regenerate bundled wallpapers
pnpm props              # re-bake KayKit Halloween Bits props (needs the pack; HALLOWEEN_BITS=<Assets/gltf>)
pnpm cargo test --lib   # Rust tests via scripts/cargo.mjs (works from any shell)
node scripts/generate-app-icon.mjs && pnpm tauri icon src-tauri/icons/source.png   # app/tray icon
```

## Windows build gotcha (important)

Git Bash finds GNU `/usr/bin/link` before the MSVC linker and may not have `~/.cargo/bin` on
PATH, so a plain `cargo` in bash fails at link time. **Always run cargo through
`node scripts/cargo.mjs <args>`** (or `pnpm cargo <args>`): it removes Git/MSYS tool folders
from PATH, puts `~/.cargo/bin` first and runs in `src-tauri/`. Rust + MSVC Build Tools are
required to build.

## WebView2 browser arguments must match

Every window shares one WebView2 data directory, so every window must be created with the
same browser arguments or WebView2 refuses to start the later ones. The set lives in
`overlay::BROWSER_ARGS` and in the `main` window's `additionalBrowserArgs` in
`tauri.conf.json` — change both together. It includes
`--autoplay-policy=no-user-gesture-required` so theme music and overlay sounds can play.

## Version pins that matter

- **Vitest is pinned to 2.x** because the project uses Vite 5. Vitest 5 needs Vite 6 and will
  fail to start here. Do not bump Vitest without also moving to Vite 6.
- Tauri 2.x. The `no_redirection_bitmap` window option and `macOSPrivateApi` are relied on.

## Architecture rules (repeat of the load-bearing ones)

- **Rust owns state; the frontend renders snapshots.** The game loop (one ~30 Hz thread in
  `runtime.rs`) is the single source of truth. The frontend subscribes to the per-window
  `game-snapshot` event, interpolates between snapshots, and draws. Commands mutate state in
  Rust; the frontend never does.
- **One game loop.** Do not add a second ticking loop. The overlay uses one
  `requestAnimationFrame` loop that stops when nothing is on screen.
- **Platform code is isolated** in `src-tauri/src/platform/{windows,macos}.rs` behind the
  functions re-exported from `platform/mod.rs`. No `#[cfg(windows)]` scattered through game or
  UI code.
- **Effects are data + a pure draw function.** Rust decides when an effect fires and gives it a
  seed; the overlay draws it deterministically from `(kind, seed, progress)`. Every effect
  declares `max_flash_rate` (≤ 3) and is covered by the photosensitivity Vitest.

## Testing conventions

- Rust: unit tests live in each module under `#[cfg(test)]`. Movement/scheduler/stats tests are
  deterministic (seeded `StdRng`, a simulated clock). Timezone/DST stats use `chrono-tz` zones.
- Frontend: Vitest files are `*.test.ts` beside the source. The photosensitivity test
  (`src/overlay/effects/photosensitivity.test.ts`) renders every effect with `@napi-rs/canvas`
  and asserts ≤ 3 luminance flashes/sec — keep it green when adding effects.
- A change isn't done until `cargo test --lib`, `pnpm exec tsc --noEmit`, and `pnpm test` pass.

## Style

- TypeScript: functional components, Zustand for shared state (`src/stores/app.ts`), typed Tauri
  command wrappers in `src/services/api.ts`. Tailwind tokens live in `tailwind.config.js`
  (`hex`, `panel`, `panel2`, `line`, `pumpkin`, `ember`, `witch`, `bone`) — prefer these over
  raw `neutral-*`. Visible focus rings on every control; no all-caps UI labels.
- Rust: `thiserror`-free simple `Result<_, String>` at the command boundary; log with `log`.
  Keep commands thin; put logic in `runtime.rs`/`game/`.
