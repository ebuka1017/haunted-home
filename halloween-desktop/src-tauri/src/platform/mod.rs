//! Platform adapters. All OS-specific code lives in `windows.rs` / `macos.rs`; the rest of
//! the app only calls the functions re-exported here.

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use crate::game::movement::Platform;
use std::collections::HashMap;

/// A monitor in physical pixels (virtual-screen coordinates; may be negative).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MonitorInfo {
    pub id: i32,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
    pub primary: bool,
}

impl MonitorInfo {
    pub fn logical_size(&self) -> (f32, f32) {
        (self.width as f32 / self.scale as f32, self.height as f32 / self.scale as f32)
    }

    fn contains(&self, px: f64, py: f64) -> bool {
        px >= self.x as f64 && px < (self.x + self.width as i32) as f64 && py >= self.y as f64 && py < (self.y + self.height as i32) as f64
    }
}

/// Convert a global physical cursor position to `(display id, local logical x, local logical y)`.
/// Handles negative monitor offsets and different scale factors per monitor.
pub fn locate(monitors: &[MonitorInfo], cx: f64, cy: f64) -> Option<(i32, f32, f32)> {
    monitors.iter().find(|m| m.contains(cx, cy)).map(|m| (m.id, ((cx - m.x as f64) / m.scale) as f32, ((cy - m.y as f64) / m.scale) as f32))
}

/// A top-level window rectangle in physical virtual-screen pixels, listed front to back.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WinRect {
    pub id: u64,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// Visible part of each window's top edge that is not hidden behind a window in front of
/// it. `windows` must be ordered front to back. Returns `(id, x, y, width)` per window,
/// keeping only the longest uncovered stretch and ignoring stretches shorter than `min_w`.
pub fn visible_top_edges(windows: &[WinRect], min_w: i32) -> Vec<(u64, i32, i32, i32)> {
    let mut out = Vec::new();
    for (i, win) in windows.iter().enumerate() {
        let mut spans: Vec<(i32, i32)> = vec![(win.x, win.x + win.w)];
        for front in &windows[..i] {
            // A window in front hides the edge if its vertical extent includes the edge row.
            if front.y <= win.y && win.y <= front.y + front.h {
                let (fl, fr) = (front.x, front.x + front.w);
                spans = spans
                    .into_iter()
                    .flat_map(|(l, r)| {
                        if fr <= l || fl >= r {
                            vec![(l, r)]
                        } else {
                            let mut parts = Vec::new();
                            if fl > l {
                                parts.push((l, fl));
                            }
                            if fr < r {
                                parts.push((fr, r));
                            }
                            parts
                        }
                    })
                    .collect();
            }
        }
        if let Some((l, r)) = spans.into_iter().max_by_key(|(l, r)| r - l) {
            if r - l >= min_w {
                out.push((win.id, l, win.y, r - l));
            }
        }
    }
    out
}

/// Group window top edges by display, converted to local logical coordinates.
pub fn platforms_by_display(monitors: &[MonitorInfo], windows: &[WinRect]) -> HashMap<i32, Vec<Platform>> {
    let mut map: HashMap<i32, Vec<Platform>> = HashMap::new();
    for (id, x, y, w) in visible_top_edges(windows, 160) {
        let (cx, cy) = (x as f64 + w as f64 / 2.0, y as f64 + 1.0);
        if let Some(m) = monitors.iter().find(|m| m.contains(cx, cy)) {
            let s = m.scale as f32;
            let lx = (x - m.x) as f32 / s;
            let ly = (y - m.y) as f32 / s;
            let (mw, _) = m.logical_size();
            let lw = (w as f32 / s).min(mw - lx.max(0.0));
            map.entry(m.id).or_default().push(Platform { id, x: lx.max(0.0), y: ly, w: lw });
        }
    }
    map
}

// ------------------------------------------------- OS-specific entry points

/// Global cursor position in physical virtual-screen pixels.
pub fn cursor_position(app: &tauri::AppHandle) -> Option<(f64, f64)> {
    #[cfg(windows)]
    {
        let _ = app;
        windows::cursor_position()
    }
    #[cfg(not(windows))]
    {
        app.cursor_position().ok().map(|p| (p.x, p.y))
    }
}

/// Make an overlay window non-activating so it never steals keyboard focus.
pub fn make_overlay_non_activating(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        windows::apply_overlay_styles(hwnd.0 as isize);
    }
    #[cfg(target_os = "macos")]
    macos::configure_overlay(window);
    #[cfg(not(any(windows, target_os = "macos")))]
    let _ = window;
}

/// True while the lock screen / secure desktop is showing.
pub fn is_session_locked() -> bool {
    #[cfg(windows)]
    {
        windows::is_session_locked()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// True while a fullscreen app (game, video, presentation) is in the foreground.
pub fn fullscreen_app_active() -> bool {
    #[cfg(windows)]
    {
        windows::fullscreen_app_active()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// Whether the primary mouse button is held down right now. `None` where unknown.
pub fn primary_button_down() -> Option<bool> {
    #[cfg(windows)]
    {
        Some(windows::primary_button_down())
    }
    #[cfg(not(windows))]
    {
        None
    }
}

/// Visible top-level windows, front to back. Empty where unsupported (macOS).
pub fn visible_windows() -> Vec<WinRect> {
    #[cfg(windows)]
    {
        windows::visible_windows()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn layout() -> Vec<MonitorInfo> {
        vec![
            // Primary 4K @ 200% (3840x2160 physical).
            MonitorInfo { id: 0, x: 0, y: 0, width: 3840, height: 2160, scale: 2.0, primary: true },
            // 1080p @ 100% placed to the LEFT of primary (negative x offset).
            MonitorInfo { id: 1, x: -1920, y: 200, width: 1920, height: 1080, scale: 1.0, primary: false },
            // 1440p @ 125% above the primary (negative y offset).
            MonitorInfo { id: 2, x: 0, y: -1440, width: 2560, height: 1440, scale: 1.25, primary: false },
        ]
    }

    #[test]
    fn cursor_maps_to_local_logical_coordinates() {
        let m = layout();
        assert_eq!(locate(&m, 400.0, 600.0), Some((0, 200.0, 300.0)));
        assert_eq!(locate(&m, -1920.0, 200.0), Some((1, 0.0, 0.0)));
        assert_eq!(locate(&m, -100.0, 700.0), Some((1, 1820.0, 500.0)));
        assert_eq!(locate(&m, 1250.0, -1.0), Some((2, 1000.0, 1151.2)));
    }

    #[test]
    fn cursor_outside_every_monitor_is_none() {
        let m = layout();
        assert!(locate(&m, -2000.0, -2000.0).is_none());
        assert!(locate(&m, 5000.0, 100.0).is_none());
        // Gap above the left monitor (it starts at y=200).
        assert!(locate(&m, -500.0, 100.0).is_none());
    }

    #[test]
    fn monitor_edges_belong_to_exactly_one_monitor() {
        let m = layout();
        assert_eq!(locate(&m, 0.0, 0.0).unwrap().0, 0);
        assert_eq!(locate(&m, -1.0, 300.0).unwrap().0, 1);
    }

    #[test]
    fn logical_size_accounts_for_scale() {
        assert_eq!(layout()[0].logical_size(), (1920.0, 1080.0));
        assert_eq!(layout()[2].logical_size(), (2048.0, 1152.0));
    }

    #[test]
    fn covered_part_of_a_window_edge_is_not_a_platform() {
        // Window 1 (in front) spans x 100..700 and y 100..600, so it hides that part of
        // window 2's top edge at y=300. Window 2 keeps its longest visible stretch.
        let wins = [
            WinRect { id: 1, x: 100, y: 100, w: 600, h: 500 },
            WinRect { id: 2, x: 0, y: 300, w: 1000, h: 500 },
        ];
        let edges = visible_top_edges(&wins, 160);
        assert_eq!(edges[0], (1, 100, 100, 600));
        assert_eq!(edges[1], (2, 700, 300, 300));
    }

    #[test]
    fn fully_covered_edge_is_dropped_and_partial_edge_keeps_longest_span() {
        let wins = [
            WinRect { id: 1, x: 0, y: 0, w: 2000, h: 1000 },
            WinRect { id: 2, x: 200, y: 400, w: 500, h: 300 },
        ];
        assert_eq!(visible_top_edges(&wins, 100), vec![(1, 0, 0, 2000)]);

        let wins = [
            WinRect { id: 1, x: 300, y: 0, w: 200, h: 1000 },
            WinRect { id: 2, x: 0, y: 400, w: 1000, h: 300 },
        ];
        let e = visible_top_edges(&wins, 100);
        assert_eq!(e[1], (2, 500, 400, 500), "right span (500) is longer than left span (300)");
    }

    #[test]
    fn platforms_are_converted_per_display() {
        let m = layout();
        let wins = [WinRect { id: 9, x: -1500, y: 600, w: 800, h: 400 }];
        let p = platforms_by_display(&m, &wins);
        let on_left = &p[&1];
        assert_eq!(on_left[0], Platform { id: 9, x: 420.0, y: 400.0, w: 800.0 });
    }
}
