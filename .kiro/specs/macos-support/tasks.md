# macOS support — Tasks

Ordered. Each task notes what proves it done. Tasks 2–8 require a Mac to run; all code stays
behind `platform/` per `structure.md`. Keep Windows green throughout.

- [ ] **1. Compile cleanly on macOS (no Mac logic yet).**
  Gate every Windows-only item (`appearance.rs` colours, `GetDC`, `visible_windows`,
  session/fullscreen Win32) behind `#[cfg]`; give `platform/macos.rs` stub impls of the full
  `platform/mod.rs` surface (cursor returns Tauri's value, `visible_windows` empty, lock/
  fullscreen `false`, `make_overlay_non_activating` no-op). _Done: `cargo check --target
  x86_64-apple-darwin` and `aarch64-apple-darwin` pass (CI or a Mac)._

- [ ] **2. Transparent, click-through overlay (R2).**
  Implement `make_overlay_non_activating` with `objc2-app-kit`: `ignoresMouseEvents`,
  `collectionBehavior = canJoinAllSpaces | fullScreenAuxiliary`, non-activating panel, level
  above normal windows. _Done: overlay is invisible-framed, click-through, stays across Spaces;
  manual checklist on a Mac._

- [ ] **3. Global cursor + hotkey mapping (R3).**
  Implement `cursor_position` via Core Graphics with the bottom-left→top-left y-flip and
  per-display scale; unit-test the conversion. Verify the global-shortcut plugin fires while
  another app is focused. _Done: unit test green; a dev command prints correct per-display local
  coords; hotkey fires cross-app._

- [ ] **4. Permission detection (R3).**
  Detect Accessibility / Input Monitoring; emit `permission-needed`; dashboard shows a notice +
  a button opening the System Settings pane. Core overlay runs without it. _Done: with
  permission denied, the app explains how to fix it and still shows creatures._

- [ ] **5. Lock & fullscreen suspension (R4).**
  Implement `is_session_locked` and `fullscreen_app_active` for macOS. _Done: locking the screen
  and entering a fullscreen app both suspend the overlay._

- [ ] **6. Wallpaper set/restore (R6).**
  Add the `NSWorkspace` wallpaper path in `platform/macos.rs`, wire through
  `appearance_commands.rs` reusing the disk-first backup. Desktop panel shows "wallpaper only".
  _Done: apply + restore returns the prior wallpaper; colour toggles are absent on macOS._

- [ ] **7. Window-aware fallback (R5).**
  Keep `visible_windows` empty unless Screen Recording permission is granted; confirm spiders/
  Frankenstein fall back to edges/floor and the core loop needs no extra permission. _Done:
  creatures move correctly with no window data._

- [ ] **8. Parity pass (R7).**
  Run the full manual checklist (overlay, combat, stats survive restart, effects incl. the
  3-flash rule, workshop import, theme music pause-on-minimize, tray keeps runtime alive).
  _Done: checklist passes on a supported macOS version._

- [ ] **9. Distribution (R8).**
  Configure signing + notarization + hardened-runtime entitlements for the event tap; build
  `.app` + `.dmg`; document the permissions the user must grant. _Done: notarized DMG opens on a
  clean Mac and the core loop works._

## Notes

- Do the macOS build in a worktree/branch so Windows releases stay shippable.
- Ticking a box: update this file as each task lands.
