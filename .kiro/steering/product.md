---
inclusion: always
---

# Product: Halloween Desktop

A cross-platform desktop app (Windows shipping; macOS scaffolded) that turns the user's
desktop into an interactive haunted house. It runs in the system tray and draws a
transparent, click-through overlay over the live desktop: creatures crawl, float and walk
across the screen, blood and jump scares fire at random, and the user hunts creatures with a
configurable global hotkey. Kills are recorded in a local database and shown as statistics,
daily challenges and unlocks. Users can import their own sprite-sheet creatures.

The project lives in `halloween-desktop/`. This workspace root is effectively that project.

## Who it's for

Someone who wants ambient Halloween fun while they work, without it getting in the way. The
overlay must never block real work; the game is incidental to the user's day.

## What makes it distinct (deliberate product choices)

- **Auto-aim by default.** Pressing the kill hotkey hits the nearest creature the equipped
  weapon can kill — no precise mouse aiming. A "Precise" mode (cursor on hitbox) is opt-in.
- **Window-aware creatures.** Spiders walk along window title bars and drop on a web from a
  window's top edge; Frankenstein strolls along window tops. Read-only: never injects into or
  modifies other apps.
- **Theme songs on open.** Bundled audio plays once when the dashboard opens; pauses when the
  window is minimized or hidden to the tray.
- **Consent-gated, reversible "reskin"** (Windows): optional system-wide Halloween colours and
  wallpaper, off until the user accepts, always reversible, with an always-available tray
  "Restore my desktop" and a `--restore-appearance` CLI flag.

## Non-negotiable rules

1. **Offline only.** No network calls, no account, no telemetry. Everything stays on the PC.
2. **The overlay never blocks interaction.** It is transparent and click-through; it must not
   steal focus or keyboard input. It hides during exclusive-fullscreen apps and while the PC
   is locked.
3. **The game runtime is independent of the dashboard window.** Closing the dashboard hides it
   to the tray; the haunting keeps running.
4. **Rust owns the authoritative game state.** The frontend only renders snapshots and issues
   commands. The frontend never simulates or mutates game state itself.
5. **Photosensitivity is a hard rule.** No effect may flash more than 3 times per second. It is
   enforced by a Rust check on every effect definition and a Vitest luminance sampler that
   renders each effect frame-by-frame. Reduced-motion suppresses screen shake and the most
   intense scares.
6. **Intrusive and invasive features are consent-gated.** The overlay + global hotkey require
   accepting the onboarding; the system reskin requires a separate, explicit opt-in. Both are
   withdrawable in Settings, which tears everything down immediately.
7. **Custom sprites require no code change**, and imported files are treated as untrusted:
   validated, re-encoded, never executed.
8. **Never fake functionality.** Statistics come from real SQLite queries; assets are real
   (procedurally generated here), not placeholder stand-ins.

## Platform parity (explicit)

The system reskin (system colours) is Windows-only; macOS gets wallpaper + limited tint only.
Do not invent private-API workarounds on macOS. State platform limits plainly in the UI.
