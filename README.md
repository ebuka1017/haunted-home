# Halloween Desktop

A Windows desktop app built with **Tauri 2 + React + TypeScript + Rust** that haunts your desktop. Creatures crawl, float and walk across your screen, blood and jump scares appear at random, and you kill creatures with a global shortcut (auto-aim or precise). Kills are saved locally as statistics, daily challenges and unlocks, and you can import your own sprite-sheet creatures. macOS support is planned (see `.kiro/specs/macos-support/`).

## Getting started

The app runs on Windows 10 and 11.

### 1. Install the tools (one time)

| Tool | How to install |
| --- | --- |
| Node.js 20 or newer | Download from [nodejs.org](https://nodejs.org) |
| pnpm | `npm install -g pnpm` |
| Visual Studio 2022 Build Tools with **Desktop development with C++** | In an **administrator** terminal: `winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"` |
| Rust (stable, MSVC toolchain) | `winget install --id Rustlang.Rustup`, then open a new terminal and run `rustup default stable-msvc` |

WebView2 comes with Windows 11. On Windows 10, if the check in step 2 reports WebView2 missing, install the Evergreen runtime from Microsoft.

### 2. Build and run

From the repo root:

```bash
pnpm install                  # first time only
pnpm app info                 # optional: checks Node, Rust, MSVC and WebView2
pnpm app dev                  # run with live reload while you change the code
pnpm app build --no-bundle    # build the app
```

The build produces `src-tauri\target\release\halloween-desktop.exe`. Double-click it to play. The first build takes several minutes; later builds take one to three.

Use `pnpm app` rather than `pnpm tauri`, and `pnpm cargo` rather than `cargo`. They work in any terminal. In Git Bash, the GNU `link` tool hides the Microsoft linker and Rust builds fail; the wrappers fix the PATH first.

`pnpm app build` without `--no-bundle` also tries to make installers in `src-tauri\target\release\bundle\`. That hasn't been tested yet, and the first run downloads the installer tools.

### 3. First run

1. Six short welcome screens explain what the app does: the see-through overlay, the kill shortcut (you choose it here), local-only storage, and the safety limits on scares. Tick the box on the last screen and press **Start the haunting**. Nothing appears on your desktop before that.
2. On the Dashboard, press **Start**. The dashboard minimizes and the first creature appears within 12 seconds.
3. To kill a creature, press your kill shortcut (default **Ctrl+Shift+K**). With auto-aim, the default, the shot hits the creature nearest your mouse pointer. To require pointing right at it, choose **Precise** in Arsenal.
4. To get back to the dashboard, click the pumpkins in the bottom-right corner or the tray icon. Drag the pumpkins to move them to another corner.

### Everyday controls

| To | Do this |
| --- | --- |
| Pause and clear all creatures and effects | Press **Ctrl+Alt+Shift+H** (press again to resume), or tray → Pause effects |
| Get a scare on demand | Dashboard → Scare me now, or tray → Scare me now |
| Undo the Windows reskin | Tray → **Restore my desktop**, or run `halloween-desktop.exe --restore-appearance` |
| Quit | Tray → Quit. Closing the dashboard only hides it, and the haunting keeps running. |

In Settings you can turn on reduced motion (no screen shake, milder scares), set quiet hours, and change the theme song volume. Desktop → Effects switches individual effects on and off.

### Your data

Kills, statistics and settings are stored in `%APPDATA%\com.halloweendesktop.haunt\halloween.db`. The app makes no network connections. To clear your kill history, use Settings → Reset all statistics.

### Customize

- **Theme songs:** put `.mp3`, `.ogg`, `.m4a` or `.wav` files in `src/assets/music/` and rebuild. They play in a loop as a playlist.
- **Your own creatures:** Workshop → import a PNG sprite sheet. No rebuild needed.
- **Built-in art:** `pnpm sprites`, `pnpm art` and `pnpm wallpapers` regenerate the creatures, illustrations and wallpapers. `pnpm props` re-renders the KayKit Halloween Bits props and needs that pack on disk; set `HALLOWEEN_BITS` to its `Assets/gltf` folder.

### Tests

```bash
pnpm test               # frontend (Vitest), including the 3-flashes-per-second check on every effect
pnpm cargo test --lib   # Rust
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
.kiro/                # Kiro specs, steering, hooks and skills
agent-skills/         # the same skills for other AI coding tools (not used by the app)
```

## Non-negotiable rules

1. Offline only. 2. Runtime independent of the dashboard. 3. Overlay never blocks desktop interaction. 4. Global hotkey works while other apps have focus. 5. All kills persisted in SQLite. 6/7. Shared entity + sprite-animation systems for all creatures. 8. Custom sprites require no code change. 9. Platform code isolated. 10. No placeholder/mock data in production.
