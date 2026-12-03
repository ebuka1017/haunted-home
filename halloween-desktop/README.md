# Halloween Desktop

Cross-platform (Windows + macOS) desktop overlay app built with **Tauri 2 + React + TypeScript + Rust**. It renders animated creatures and horror effects over the live desktop, lets the user eliminate creatures via a configurable global hotkey (aiming with the real cursor), persists kills in SQLite, and supports importing custom sprite-sheet creatures.

## Status

Scaffold stage. The folder skeleton, frontend config, and shared TypeScript types are in place. The native build is **blocked pending toolchain install**:

- Rust toolchain (`rustc`/`cargo`) — not yet installed
- MSVC C++ Build Tools (Windows) — not yet installed
- pnpm — installed (`npm i -g pnpm`)

Install order (once ready):

1. MSVC Build Tools (elevated terminal):
   `winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"`
2. Rust (normal terminal):
   `winget install --id Rustlang.Rustup`
3. Reopen the terminal, then `rustup default stable-msvc`.

Then, in `halloween-desktop/`:

```bash
pnpm install
pnpm tauri dev
```

## Architecture (summary)

- **Main window** — React dashboard: Creatures / Arsenal / Statistics / Workshop / Settings.
- **Overlay window(s)** — one transparent, borderless, always-on-top, click-through canvas per monitor; renders creatures/effects/bullets/death animations via Canvas 2D.
- **Rust runtime** — owns authoritative game state (entities, spawning, movement, collision, weapons), SQLite persistence, platform adapters (cursor, wallpaper, reskin, lock-screen), tray, global shortcut, autostart, single-instance.

See the project plan (Tasks 1–33) for the milestone roadmap.

## Structure

```
src/
  app/{dashboard,creatures,arsenal,statistics,workshop,settings}/
  overlay/            # transparent overlay window + Canvas/Sprite/Particle renderers
  components/ stores/ hooks/ services/ types/
  assets/{creatures,weapons,effects,sounds,wallpapers}/
src-tauri/
  src/{main.rs,lib.rs,commands.rs,database.rs,runtime.rs}
  src/game/{engine,entity,scheduler,collision,weapons,statistics}.rs
  src/platform/{windows,macos}.rs
  capabilities/ migrations/ tauri.conf.json
```

## Non-negotiable rules

1. Offline only. 2. Runtime independent of the dashboard. 3. Overlay never blocks desktop interaction. 4. Global hotkey works while other apps have focus. 5. All kills persisted in SQLite. 6/7. Shared entity + sprite-animation systems for all creatures. 8. Custom sprites require no code change. 9. Platform code isolated. 10. No placeholder/mock data in production.
