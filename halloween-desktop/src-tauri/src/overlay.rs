//! Overlay window management: one transparent, borderless, always-on-top, click-through,
//! non-activating window per monitor. The overlays are created only after the user has
//! accepted the consent dialog and are destroyed again when consent is revoked.

use crate::platform::{self, MonitorInfo};
use crate::runtime::Runtime;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

static SYNC_RUNNING: AtomicBool = AtomicBool::new(false);
/// Set when a sync was requested while one was already running, so it runs again.
static SYNC_DIRTY: AtomicBool = AtomicBool::new(false);

pub const OVERLAY_PREFIX: &str = "overlay-";

/// Monitors sorted left-to-right, then top-to-bottom, with stable indexes as ids.
pub fn list_monitors(app: &AppHandle) -> Vec<MonitorInfo> {
    let mut monitors = app.available_monitors().unwrap_or_default();
    let primary = app.primary_monitor().ok().flatten();
    monitors.sort_by_key(|m| (m.position().x, m.position().y));
    monitors
        .iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            id: i as i32,
            x: m.position().x,
            y: m.position().y,
            width: m.size().width,
            height: m.size().height,
            scale: m.scale_factor(),
            primary: primary.as_ref().map(|p| p.position() == m.position()).unwrap_or(false),
        })
        .collect()
}

fn desired_monitors(app: &AppHandle, rt: &Runtime) -> Vec<MonitorInfo> {
    let s = rt.lock().settings.clone();
    if !s.accepted_intrusive || !s.overlay_enabled {
        return Vec::new();
    }
    let all = list_monitors(app);
    if s.multi_monitor {
        return all;
    }
    let primary = all.iter().find(|m| m.primary).or_else(|| all.first()).copied();
    primary.into_iter().collect()
}

pub fn destroy_overlays(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(OVERLAY_PREFIX) {
            let _ = window.destroy();
        }
    }
}

/// Keep overlays out of screenshots and screen sharing (they stay visible on the monitor).
pub fn apply_capture_protection(app: &AppHandle, on: bool) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(OVERLAY_PREFIX) {
            let _ = window.set_content_protected(on);
        }
    }
}

fn create_overlay(app: &AppHandle, m: &MonitorInfo, hide_from_capture: bool) -> tauri::Result<()> {
    let label = format!("{OVERLAY_PREFIX}{}", m.id);
    // The page reads this before any script runs, so it never paints a dashboard background.
    let init = format!("window.__HD_OVERLAY__ = {{ displayId: {} }};", m.id);
    let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .initialization_script(init)
        .content_protected(hide_from_capture)
        .title("Halloween Desktop Overlay")
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .shadow(false)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .focused(false)
        .focusable(false)
        .visible(false);
    // Avoids the white flash before the transparent webview renders (Windows only).
    #[cfg(windows)]
    let builder = builder.no_redirection_bitmap(true);
    #[cfg(target_os = "macos")]
    let builder = builder.visible_on_all_workspaces(true);

    let window = builder.build()?;
    window.set_position(PhysicalPosition::new(m.x, m.y))?;
    window.set_size(PhysicalSize::new(m.width, m.height))?;
    window.set_position(PhysicalPosition::new(m.x, m.y))?;
    // Click-through is set ONCE and never toggled (toggling is what causes compositor
    // glitches on some Windows builds).
    window.set_ignore_cursor_events(true)?;
    platform::make_overlay_non_activating(&window);
    window.show()?;
    Ok(())
}

/// Make the set of overlay windows match settings (consent, enabled, multi-monitor) and the
/// current monitor layout. Cheap no-op when nothing changed.
pub fn sync(app: &AppHandle) {
    let rt = app.state::<Arc<Runtime>>();
    let want = desired_monitors(app, &rt);
    let have = rt.lock().overlay_monitors.clone();
    if want == have {
        return;
    }
    destroy_overlays(app);
    let hide = rt.lock().settings.hide_from_capture;
    let mut created = Vec::new();
    for m in &want {
        match create_overlay(app, m, hide) {
            Ok(()) => created.push(*m),
            Err(e) => log::error!("could not create overlay for monitor {}: {e}", m.id),
        }
    }
    // If creation failed we still record what exists so we do not spin every 3 seconds on a
    // mismatch that cannot be fixed; a layout/setting change triggers a retry.
    rt.set_overlay_monitors(if created.len() == want.len() { want } else { created });
}

/// Tear every overlay down and rebuild from scratch (the Desktop panel's "Restart overlay").
pub fn restart(app: &AppHandle) {
    destroy_overlays(app);
    app.state::<Arc<Runtime>>().set_overlay_monitors(Vec::new());
    sync_in_background(app);
}

/// Window creation must not run on the main thread's callbacks (deadlocks on Windows).
pub fn sync_in_background(app: &AppHandle) {
    if SYNC_RUNNING.swap(true, Ordering::SeqCst) {
        SYNC_DIRTY.store(true, Ordering::SeqCst);
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        loop {
            SYNC_DIRTY.store(false, Ordering::SeqCst);
            sync(&app);
            if !SYNC_DIRTY.load(Ordering::SeqCst) {
                break;
            }
        }
        SYNC_RUNNING.store(false, Ordering::SeqCst);
    });
}
