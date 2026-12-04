//! macOS-specific integrations.
//!
//! NOTE: this module has not been compiled or run yet (development is on Windows).
//! Cursor position comes from Tauri (`AppHandle::cursor_position`), which already returns
//! virtual-screen physical pixels, so no private APIs are needed.
//!
//! Known gap: Tauri does not expose `NSWindowCollectionBehaviorFullScreenAuxiliary`, so the
//! overlay cannot appear over *native fullscreen* Spaces without small `objc2` code.

pub fn configure_overlay(window: &tauri::WebviewWindow) {
    // `canJoinAllSpaces`: keep the overlay visible on every Space.
    let _ = window.set_visible_on_all_workspaces(true);
}
