# macOS support — Design

## Guiding constraints

- Follow `structure.md`: all OS-specific code stays in `platform/macos.rs` behind the
  `platform/mod.rs` re-exports. No `#[cfg(target_os = "macos")]` leaking into `game/` or UI.
- Follow `product.md`: offline, overlay never blocks interaction, Rust owns state, reskin is
  Windows-only on the colour side.
- Do not regress Windows. Every change is either shared or `#[cfg]`-gated.

## 1. Compilation boundary

`platform/mod.rs` already defines the surface: `cursor_position`, `locate`,
`visible_windows`, `platforms_by_display`, `is_session_locked`, `fullscreen_app_active`,
`make_overlay_non_activating`. macOS implementations:

| Function | macOS approach |
|---|---|
| `cursor_position` | `CGEvent::new`→`location` (Core Graphics), virtual-screen pixels. |
| `is_session_locked` | `CGSessionCopyCurrentDictionary` `kCGSSessionOnConsoleKey`, or the `com.apple.screenIsLocked` distributed notification already noted in `macos.rs`. |
| `fullscreen_app_active` | `NSWorkspace` frontmost app + its window `NSScreen` coverage, or `presentationOptions`. |
| `visible_windows` | Requires `CGWindowListCopyWindowInfo`, which needs Screen Recording permission. **Default off**: return empty, so window-aware creatures fall back (R5). |
| `make_overlay_non_activating` | `NSWindow` level + `collectionBehavior` (`canJoinAllSpaces | fullScreenAuxiliary`), `ignoresMouseEvents`, `.nonactivatingPanel` style. |

Use `objc2` + `objc2-app-kit` / `core-graphics`; keep all unsafe FFI in `macos.rs`.

## 2. Overlay window

Tauri gives transparent + always-on-top + skip-taskbar. macOS extras not exposed by Tauri are
applied in `make_overlay_non_activating(window)` via the `NSWindow` handle:
`setIgnoresMouseEvents: true`, `collectionBehavior` for Spaces, window level above normal but
below the screen-saver. Keep `set_ignore_cursor_events(true)` as the cross-platform primary; the
native call is the macOS belt-and-braces.

## 3. Cursor mapping

`locate()` is already OS-agnostic (monitor bounds + scale). Only `cursor_position` differs. macOS
reports points in a bottom-left origin, per-display scale; normalize to the same top-left
virtual-screen pixel space Windows uses, inside `macos.rs`, before `locate()` sees it. Add unit
tests for the y-flip conversion with synthetic `NSScreen`-like layouts.

## 4. Permissions

A small `permissions` check in `macos.rs`: on first hotkey registration, detect Accessibility /
Input Monitoring; if missing, emit a `permission-needed` event the dashboard turns into a
Settings notice with a button that opens the relevant System Settings pane
(`x-apple.systempreferences:`). The core overlay (no global hotkey) still runs without it.

## 5. Wallpaper & reskin

`appearance.rs` is already `#[cfg(windows)]` for colours and returns a clear "Windows only"
error elsewhere. Add a macOS wallpaper path in `platform/macos.rs`
(`NSWorkspace setDesktopImageURL:forScreen:options:error:`) wired through
`appearance_commands.rs`, reusing the disk-first backup/restore already built. The Desktop panel
already hides colour toggles behind platform checks — surface "wallpaper only on macOS".

## 6. Tray, autostart, single-instance

All via existing Tauri plugins; verify the tray icon template rendering on macOS (monochrome
template image) and that close-to-tray keeps the runtime alive (app should not quit on last
window close — set the activation policy to Accessory so there's no Dock bouncing if desired).

## 7. Testing

- Rust: the coordinate y-flip conversion is unit-testable without a Mac. The rest needs a Mac —
  add a manual checklist mirroring the Windows one (overlay transparent/click-through, hotkey
  with another app focused, lock/fullscreen suspend, wallpaper restore).
- Frontend: unchanged; shared.

## Risks

- `CGWindowListCopyWindowInfo` permission friction → window-aware creatures degraded on macOS
  (accepted, R5).
- Notarization + hardened runtime may flag the global event tap; document the entitlements.
- Tauri's macOS transparency requires `macOSPrivateApi` (already enabled) — confirm it does not
  block App Store distribution (direct-download/DMG is the target, so acceptable).
