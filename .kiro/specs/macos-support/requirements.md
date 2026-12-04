# macOS support — Requirements

## Overview

Halloween Desktop is feature-complete and shipping on Windows. The macOS code paths are
scaffolded (`platform/macos.rs`, `macOSPrivateApi`, `visible_on_all_workspaces`) but have never
been compiled or run on a Mac. This spec brings macOS to functional parity for the core loop —
transparent overlay, creatures, combat, stats, effects, workshop — while honouring the already
documented platform limits (no system-wide colour reskin on macOS).

Requirements use EARS notation (WHEN/WHILE/IF…THEN/WHERE … THE SYSTEM SHALL …).

## R1 — Build & run on macOS

- WHEN the project is built on macOS with the standard toolchain, THE SYSTEM SHALL compile and
  produce a runnable `.app` with no Windows-only code in the compile path.
- WHERE a capability exists only on Windows (system colours, `GetDC` drawing, Win32 window
  enumeration), THE SYSTEM SHALL compile it out on macOS behind `platform/` and expose a
  no-op or documented-limited equivalent.

## R2 — Transparent overlay

- WHEN the overlay window is created on macOS, THE SYSTEM SHALL render with a fully transparent
  background (requires `macOSPrivateApi` + transparent window) and no visible frame or shadow.
- THE SYSTEM SHALL make the overlay click-through so clicks, typing and dragging reach the apps
  beneath it, and SHALL NOT let the overlay take keyboard focus.
- WHILE the user switches Spaces or enters a standard full-screen Space, THE SYSTEM SHALL keep
  the overlay visible where supported (`canJoinAllSpaces` + `fullScreenAuxiliary`).
- IF the overlay cannot be made auxiliary over a native full-screen Space, THEN THE SYSTEM SHALL
  hide the overlay for that Space rather than block it, consistent with the fullscreen rule.

## R3 — Global cursor & combat

- WHEN the kill hotkey fires on macOS, THE SYSTEM SHALL read the global cursor position in
  virtual-screen coordinates and map it to the correct display's local logical coordinates.
- THE SYSTEM SHALL support both Auto-aim and Precise targeting identically to Windows.
- IF macOS Accessibility/Input Monitoring permission is required for the global hotkey or cursor
  read, THEN THE SYSTEM SHALL detect the missing permission and show the user how to grant it,
  rather than failing silently.

## R4 — Lock & fullscreen suspension

- WHILE the screen is locked or the login window is showing, THE SYSTEM SHALL suspend spawning
  and hide the overlay.
- WHILE a fullscreen app is frontmost and "hide during fullscreen apps" is on, THE SYSTEM SHALL
  hide the overlay.

## R5 — Platform parity exceptions (explicit, not bugs)

- WHERE the user opens the desktop reskin on macOS, THE SYSTEM SHALL offer wallpaper change
  only and SHALL clearly state that system-wide colour theming is Windows-only.
- THE SYSTEM SHALL NOT use private or undocumented macOS APIs to approximate the Windows reskin.
- WHERE window-aware creatures depend on enumerating other apps' window rectangles, IF macOS
  cannot provide them without Screen Recording permission, THEN THE SYSTEM SHALL fall back to
  screen-edge/floor movement and SHALL NOT require that permission for the core loop.

## R6 — Wallpaper

- WHEN the user applies a Halloween wallpaper on macOS, THE SYSTEM SHALL set it via the
  supported `NSWorkspace` API and SHALL restore the previous wallpaper on disable/exit, with the
  same disk-first backup used on Windows.

## R7 — Parity of everything else

- THE SYSTEM SHALL keep creatures, movement, spawning, effects (with the ≤3 flash/sec rule),
  weapons, SQLite statistics, daily challenges, workshop import, theme music, tray and
  single-instance behaviour identical to Windows.

## R8 — Distribution

- WHEN a macOS release is produced, THE SYSTEM SHALL build a signed, notarized `.app`/`.dmg`,
  and SHALL request the minimum permissions needed, documented for the user.

## Out of scope

System-wide colour reskin on macOS; Tier-2 invasive window-surface drawing (Windows-only
spike); multi-monitor differences beyond the existing per-monitor model.
