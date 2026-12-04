//! Overlay window management: one transparent, borderless, always-on-top, click-through,
//! non-activating window per monitor. The overlays are created only after the user has
//! accepted the consent dialog and are destroyed again when consent is revoked.

use crate::platform::{self, MonitorInfo};
use crate::runtime::Runtime;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

static SYNC_RUNNING: AtomicBool = AtomicBool::new(false);
/// Set when a sync was requested while one was already running, so it runs again.
static SYNC_DIRTY: AtomicBool = AtomicBool::new(false);

pub const OVERLAY_PREFIX: &str = "overlay-";
pub const LAUNCHER_LABEL: &str = "launcher";
/// Launcher widget size and its gap from the work-area edge, in logical pixels.
const LAUNCHER_SIZE: f64 = 150.0;
const LAUNCHER_MARGIN: f64 = 16.0;

/// WebView2 browser arguments. Every window must use the same set: webviews that share a data
/// directory but differ in arguments can fail to start. Keep in sync with the `main` window's
/// `additionalBrowserArgs` in tauri.conf.json.
pub const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// A rectangle in physical virtual-screen pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    fn contains(&self, px: i32, py: i32) -> bool {
        px >= self.x && px < self.x + self.w && py >= self.y && py < self.y + self.h
    }
}

/// Which corner (0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right) of `area` a point is
/// nearest to.
pub fn corner_of(area: Rect, px: i32, py: i32) -> u8 {
    let right = px - area.x > area.w / 2;
    let down = py - area.y > area.h / 2;
    match (right, down) {
        (false, false) => 0,
        (true, false) => 1,
        (false, true) => 2,
        (true, true) => 3,
    }
}

/// Top-left position of a `size`-square widget tucked into `corner` of `area`, `margin` in.
pub fn corner_origin(area: Rect, size: i32, margin: i32, corner: u8) -> (i32, i32) {
    let right = corner == 1 || corner == 3;
    let down = corner == 2 || corner == 3;
    let x = if right { area.x + area.w - size - margin } else { area.x + margin };
    let y = if down { area.y + area.h - size - margin } else { area.y + margin };
    (x, y)
}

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

/// Keep overlays and the launcher out of screenshots and screen sharing (they stay visible on
/// the monitor).
pub fn apply_capture_protection(app: &AppHandle, on: bool) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(OVERLAY_PREFIX) || label == LAUNCHER_LABEL {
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
        .additional_browser_args(BROWSER_ARGS)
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
    sync_launcher(app);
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

// ---------------------------------------------------------------- launcher
//
// A small always-on-top window holding a group of pumpkins in a screen corner. Clicking it
// opens the dashboard; dragging it hands the move to the OS and, on release, snaps it to the
// nearest corner of whichever monitor it was dropped on. Unlike the overlays it is NOT
// click-through (it has to take clicks), but it never takes keyboard focus.

/// Set while the user drags the launcher, so periodic syncs never fight the drag.
static LAUNCHER_DRAGGING: AtomicBool = AtomicBool::new(false);

/// A monitor's full bounds and its work area (the part the taskbar doesn't cover), in
/// physical pixels, listed in the same left-to-right order as `list_monitors`.
#[derive(Debug, Clone, Copy)]
struct Screen {
    bounds: Rect,
    work: Rect,
    scale: f64,
    primary: bool,
}

fn screens(app: &AppHandle) -> Vec<Screen> {
    let mut monitors = app.available_monitors().unwrap_or_default();
    let primary = app.primary_monitor().ok().flatten();
    monitors.sort_by_key(|m| (m.position().x, m.position().y));
    monitors
        .iter()
        .map(|m| {
            let wa = m.work_area();
            Screen {
                bounds: Rect { x: m.position().x, y: m.position().y, w: m.size().width as i32, h: m.size().height as i32 },
                work: Rect { x: wa.position.x, y: wa.position.y, w: wa.size.width as i32, h: wa.size.height as i32 },
                scale: m.scale_factor(),
                primary: primary.as_ref().map(|p| p.position() == m.position()).unwrap_or(false),
            }
        })
        .collect()
}

/// Index of the screen containing the point, otherwise the one whose centre is nearest.
pub fn pick_screen(bounds: &[Rect], px: i32, py: i32) -> Option<usize> {
    if let Some(i) = bounds.iter().position(|b| b.contains(px, py)) {
        return Some(i);
    }
    bounds
        .iter()
        .enumerate()
        .min_by_key(|(_, b)| {
            let (cx, cy) = (b.x as i64 + b.w as i64 / 2, b.y as i64 + b.h as i64 / 2);
            (cx - px as i64).pow(2) + (cy - py as i64).pow(2)
        })
        .map(|(i, _)| i)
}

/// The screen the launcher belongs on: the saved monitor if it still exists, else the primary.
fn target_screen(all: &[Screen], monitor: i32) -> Option<Screen> {
    if monitor >= 0 {
        if let Some(s) = all.get(monitor as usize) {
            return Some(*s);
        }
    }
    all.iter().find(|s| s.primary).or_else(|| all.first()).copied()
}

/// Move and size the launcher into `corner` of the chosen monitor's work area. Only touches
/// the window when something actually changed.
fn place_launcher(app: &AppHandle, w: &WebviewWindow, corner: u8, monitor: i32) {
    let Some(screen) = target_screen(&screens(app), monitor) else { return };
    let size = (LAUNCHER_SIZE * screen.scale).round() as i32;
    let margin = (LAUNCHER_MARGIN * screen.scale).round() as i32;
    let (x, y) = corner_origin(screen.work, size, margin, corner);
    let at_place = w.outer_position().map(|p| p.x == x && p.y == y).unwrap_or(false);
    let at_size = w.outer_size().map(|s| s.width as i32 == size && s.height as i32 == size).unwrap_or(false);
    if at_place && at_size {
        return;
    }
    // Position, size, position: moving onto a monitor with a different scale makes Windows
    // resize the window, so the final position is applied after the size settles.
    let _ = w.set_position(PhysicalPosition::new(x, y));
    let _ = w.set_size(PhysicalSize::new(size as u32, size as u32));
    let _ = w.set_position(PhysicalPosition::new(x, y));
}

fn build_launcher(app: &AppHandle, hide_from_capture: bool) -> tauri::Result<WebviewWindow> {
    let builder = WebviewWindowBuilder::new(app, LAUNCHER_LABEL, WebviewUrl::App("index.html".into()))
        .initialization_script("window.__HD_LAUNCHER__ = true;")
        .additional_browser_args(BROWSER_ARGS)
        .title("Halloween Desktop launcher")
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
        .inner_size(LAUNCHER_SIZE, LAUNCHER_SIZE)
        .content_protected(hide_from_capture)
        .visible(false);
    #[cfg(windows)]
    let builder = builder.no_redirection_bitmap(true);
    #[cfg(target_os = "macos")]
    let builder = builder.visible_on_all_workspaces(true);
    let w = builder.build()?;
    platform::make_overlay_non_activating(&w);
    Ok(w)
}

/// Create, move, show/hide or destroy the launcher so it matches settings. Hidden (not
/// destroyed) while a fullscreen app is in front, so it never covers a game or a video.
pub fn sync_launcher(app: &AppHandle) {
    if LAUNCHER_DRAGGING.load(Ordering::SeqCst) {
        return;
    }
    let rt = app.state::<Arc<Runtime>>();
    let (s, fullscreen) = {
        let st = rt.lock();
        (st.settings.clone(), st.fullscreen_busy)
    };
    let existing = app.get_webview_window(LAUNCHER_LABEL);
    if !(s.accepted_intrusive && s.corner_launcher) {
        if let Some(w) = existing {
            let _ = w.destroy();
        }
        return;
    }
    let w = match existing {
        Some(w) => w,
        None => match build_launcher(app, s.hide_from_capture) {
            Ok(w) => w,
            Err(e) => {
                log::error!("could not create the pumpkin launcher: {e}");
                return;
            }
        },
    };
    place_launcher(app, &w, s.launcher_corner, s.launcher_monitor);
    let visible = w.is_visible().unwrap_or(false);
    if s.hide_on_fullscreen && fullscreen {
        if visible {
            let _ = w.hide();
        }
    } else if !visible {
        let _ = w.show();
    }
}

/// Wait until the user lets go of the mouse after starting a drag.
fn wait_for_drag_end(app: &AppHandle) {
    let started = Instant::now();
    let mut last: Option<(i32, i32)> = None;
    let mut still_since = Instant::now();
    while started.elapsed() < Duration::from_secs(120) {
        std::thread::sleep(Duration::from_millis(40));
        match platform::primary_button_down() {
            Some(true) => {}
            Some(false) => return,
            // No button state on this platform: treat the drag as over once the window has
            // stopped moving for a moment.
            None => {
                let pos = app.get_webview_window(LAUNCHER_LABEL).and_then(|w| w.outer_position().ok()).map(|p| (p.x, p.y));
                if pos != last {
                    last = pos;
                    still_since = Instant::now();
                } else if still_since.elapsed() >= Duration::from_millis(450) {
                    return;
                }
            }
        }
    }
}

/// Snap the launcher to the nearest corner of the monitor it was dropped on, and remember it.
fn snap_launcher(app: &AppHandle) {
    let Some(w) = app.get_webview_window(LAUNCHER_LABEL) else { return };
    let (Ok(pos), Ok(size)) = (w.outer_position(), w.outer_size()) else { return };
    let (cx, cy) = (pos.x + size.width as i32 / 2, pos.y + size.height as i32 / 2);
    let all = screens(app);
    let bounds: Vec<Rect> = all.iter().map(|s| s.bounds).collect();
    let Some(i) = pick_screen(&bounds, cx, cy) else { return };
    let corner = corner_of(all[i].work, cx, cy);
    // -1 keeps "primary" robust if the monitor order changes later.
    let monitor = if all[i].primary { -1 } else { i as i32 };
    let rt = app.state::<Arc<Runtime>>();
    let s = {
        let mut st = rt.lock();
        st.settings.launcher_corner = corner;
        st.settings.launcher_monitor = monitor;
        st.settings.clone()
    };
    if let Err(e) = rt.db.save_settings(&s) {
        log::error!("could not save the launcher position: {e}");
    }
    place_launcher(app, &w, corner, monitor);
    let _ = app.emit("settings-changed", &s);
}

/// Hand the launcher to the OS to drag, then snap it to a corner once the mouse is released.
pub fn begin_launcher_drag(app: &AppHandle) {
    let Some(w) = app.get_webview_window(LAUNCHER_LABEL) else { return };
    if LAUNCHER_DRAGGING.swap(true, Ordering::SeqCst) {
        return;
    }
    if let Err(e) = w.start_dragging() {
        log::warn!("could not start dragging the launcher: {e}");
        LAUNCHER_DRAGGING.store(false, Ordering::SeqCst);
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        wait_for_drag_end(&app);
        LAUNCHER_DRAGGING.store(false, Ordering::SeqCst);
        snap_launcher(&app);
    });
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

#[cfg(test)]
mod tests {
    use super::*;

    /// 1920x1080 monitor with a 48 px taskbar along the bottom.
    const WORK: Rect = Rect { x: 0, y: 0, w: 1920, h: 1032 };

    #[test]
    fn nearest_corner_for_each_quadrant() {
        assert_eq!(corner_of(WORK, 100, 100), 0);
        assert_eq!(corner_of(WORK, 1800, 100), 1);
        assert_eq!(corner_of(WORK, 100, 1000), 2);
        assert_eq!(corner_of(WORK, 1800, 1000), 3);
    }

    #[test]
    fn launcher_stays_inside_the_work_area_in_every_corner() {
        for corner in 0..4u8 {
            let (x, y) = corner_origin(WORK, 150, 16, corner);
            assert!(x >= WORK.x && y >= WORK.y, "corner {corner}");
            assert!(x + 150 <= WORK.x + WORK.w && y + 150 <= WORK.y + WORK.h, "corner {corner}");
        }
        // Bottom-right sits above the taskbar, not behind it.
        assert_eq!(corner_origin(WORK, 150, 16, 3), (1920 - 150 - 16, 1032 - 150 - 16));
    }

    #[test]
    fn handles_a_left_taskbar_on_a_monitor_left_of_the_primary() {
        // Monitor at x=-1920 with a 48 px taskbar on its left edge.
        let work = Rect { x: -1920 + 48, y: 0, w: 1920 - 48, h: 1080 };
        assert_eq!(corner_origin(work, 150, 16, 0), (-1920 + 48 + 16, 16));
        assert_eq!(corner_of(work, -100, 1000), 3);
        assert_eq!(corner_of(work, -1800, 50), 0);
    }

    #[test]
    fn drop_point_picks_the_monitor_under_it_or_the_nearest() {
        let left = Rect { x: -1920, y: 0, w: 1920, h: 1080 };
        let main = Rect { x: 0, y: 0, w: 2560, h: 1440 };
        let screens = [left, main];
        assert_eq!(pick_screen(&screens, -500, 500), Some(0));
        assert_eq!(pick_screen(&screens, 1200, 700), Some(1));
        // Dropped off-screen: the monitor with the nearest centre wins.
        assert_eq!(pick_screen(&screens, -500, 1300), Some(0), "gap below the shorter left monitor");
        assert_eq!(pick_screen(&screens, 300, 1500), Some(1), "below the main monitor");
        assert_eq!(pick_screen(&[], 0, 0), None);
    }
}
