//! System-wide appearance ("reskin"). Windows only, gated by invasive consent, fully
//! reversible. The prior state is written to disk BEFORE any change is applied, so a
//! `--restore-appearance` launch (or the tray "Restore my desktop") can undo it even after
//! a crash. macOS has no public system-wide colour API, so only the wallpaper is touched.
//!
//! Nothing here persists to the user profile (no `SPIF_UPDATEINIFILE`): system-colour
//! changes are session-only, so a reboot or sign-out is a natural backstop.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

/// A single Halloween palette entry: Win32 `SYS_COLOR_INDEX` value and an RGB colour.
#[cfg(windows)]
const PALETTE: &[(i32, (u8, u8, u8))] = &[
    (1, (10, 6, 16)),     // COLOR_BACKGROUND / desktop
    (2, (40, 16, 60)),    // COLOR_ACTIVECAPTION
    (3, (20, 12, 28)),    // COLOR_INACTIVECAPTION
    (4, (18, 10, 24)),    // COLOR_MENU
    (5, (16, 10, 22)),    // COLOR_WINDOW
    (6, (60, 30, 90)),    // COLOR_WINDOWFRAME
    (7, (236, 130, 40)),  // COLOR_MENUTEXT
    (8, (236, 150, 70)),  // COLOR_WINDOWTEXT
    (9, (240, 160, 70)),  // COLOR_CAPTIONTEXT
    (13, (124, 30, 20)),  // COLOR_HIGHLIGHT
    (14, (255, 210, 150)), // COLOR_HIGHLIGHTTEXT
    (15, (24, 14, 32)),   // COLOR_BTNFACE
    (18, (236, 150, 70)), // COLOR_BTNTEXT
];

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SavedState {
    /// (index, 0x00BBGGRR) pairs captured before applying the palette.
    colors: Vec<(i32, u32)>,
    applied_colors: bool,
    applied_wallpaper: bool,
    prev_wallpaper: Option<String>,
}

fn state_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("appearance-backup.json"))
}

/// True while a reskin is currently applied (a backup file exists).
pub fn is_active(app: &AppHandle) -> bool {
    state_path(app).map(|p| p.exists()).unwrap_or(false)
}

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::Graphics::Gdi::{GetSysColor, SetSysColors, SYS_COLOR_INDEX};
    use windows::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, SPI_GETDESKWALLPAPER, SPI_GETHIGHCONTRAST, SPI_SETDESKWALLPAPER, SPIF_SENDCHANGE, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
    };

    #[repr(C)]
    struct HighContrast {
        cb_size: u32,
        dw_flags: u32,
        lpsz_default_scheme: *mut u16,
    }
    const HCF_HIGHCONTRASTON: u32 = 0x1;

    pub fn high_contrast_on() -> bool {
        let mut hc = HighContrast { cb_size: std::mem::size_of::<HighContrast>() as u32, dw_flags: 0, lpsz_default_scheme: std::ptr::null_mut() };
        unsafe {
            SystemParametersInfoW(SPI_GETHIGHCONTRAST, hc.cb_size, Some(&mut hc as *mut _ as *mut c_void), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0)).is_ok() && (hc.dw_flags & HCF_HIGHCONTRASTON) != 0
        }
    }

    pub fn current_wallpaper() -> Option<String> {
        let mut buf = [0u16; 1024];
        unsafe {
            SystemParametersInfoW(SPI_GETDESKWALLPAPER, buf.len() as u32, Some(buf.as_mut_ptr() as *mut c_void), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0)).ok()?;
        }
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        (end > 0).then(|| String::from_utf16_lossy(&buf[..end]))
    }

    pub fn set_wallpaper(path: &str) -> Result<(), String> {
        let mut wide: Vec<u16> = path.encode_utf16().collect();
        wide.push(0);
        unsafe {
            SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, Some(wide.as_mut_ptr() as *mut c_void), SPIF_SENDCHANGE).map_err(|e| format!("Could not set the wallpaper: {e}"))
        }
    }

    pub fn read_colors(indices: &[i32]) -> Vec<(i32, u32)> {
        indices.iter().map(|&i| (i, unsafe { GetSysColor(SYS_COLOR_INDEX(i)) })).collect()
    }

    pub fn write_colors(pairs: &[(i32, u32)]) -> Result<(), String> {
        let indices: Vec<i32> = pairs.iter().map(|(i, _)| *i).collect();
        let values: Vec<COLORREF> = pairs.iter().map(|(_, v)| COLORREF(*v)).collect();
        unsafe { SetSysColors(indices.len() as i32, indices.as_ptr(), values.as_ptr()).map_err(|e| format!("Could not change system colours: {e}")) }
    }

    pub fn rgb(r: u8, g: u8, b: u8) -> u32 {
        (r as u32) | ((g as u32) << 8) | ((b as u32) << 16)
    }
}

#[derive(Debug, Clone, Default)]
pub struct ApplyOptions {
    pub system_colors: bool,
    pub wallpaper: Option<String>,
}

/// Apply the reskin. Writes the backup to disk first.
#[cfg(windows)]
pub fn apply(app: &AppHandle, opts: ApplyOptions) -> Result<(), String> {
    use imp::*;
    if opts.system_colors && high_contrast_on() {
        return Err("Windows High Contrast mode is on, so system colours are left unchanged. Turn High Contrast off first, or use only the wallpaper.".into());
    }

    // Merge with any existing backup so repeated applies never lose the ORIGINAL values.
    let mut saved = load(app).unwrap_or(SavedState { colors: Vec::new(), applied_colors: false, applied_wallpaper: false, prev_wallpaper: None });
    if opts.system_colors && saved.colors.is_empty() {
        saved.colors = read_colors(&PALETTE.iter().map(|(i, _)| *i).collect::<Vec<_>>());
    }
    if opts.wallpaper.is_some() && !saved.applied_wallpaper {
        saved.prev_wallpaper = current_wallpaper();
    }
    saved.applied_colors |= opts.system_colors;
    saved.applied_wallpaper |= opts.wallpaper.is_some();
    store(app, &saved)?; // disk first, so a crash is still recoverable

    if opts.system_colors {
        let pairs: Vec<(i32, u32)> = PALETTE.iter().map(|(i, (r, g, b))| (*i, rgb(*r, *g, *b))).collect();
        write_colors(&pairs)?;
    }
    if let Some(w) = opts.wallpaper {
        set_wallpaper(&w)?;
    }
    Ok(())
}

#[cfg(windows)]
pub fn restore(app: &AppHandle) {
    use imp::*;
    let Some(saved) = load(app) else { return };
    if saved.applied_colors && !saved.colors.is_empty() {
        if let Err(e) = write_colors(&saved.colors) {
            log::error!("could not restore system colours: {e}");
        }
    }
    if saved.applied_wallpaper {
        if let Some(prev) = &saved.prev_wallpaper {
            let _ = set_wallpaper(prev);
        }
    }
    if let Some(p) = state_path(app) {
        let _ = std::fs::remove_file(p);
    }
}

#[cfg(not(windows))]
pub fn apply(app: &AppHandle, opts: ApplyOptions) -> Result<(), String> {
    // macOS: wallpaper only (handled by the platform layer in a later milestone).
    let _ = (app, opts);
    Err("System-wide reskin is only available on Windows. On macOS only the wallpaper can be changed.".into())
}

#[cfg(not(windows))]
pub fn restore(app: &AppHandle) {
    if let Some(p) = state_path(app) {
        let _ = std::fs::remove_file(p);
    }
}

fn load(app: &AppHandle) -> Option<SavedState> {
    let p = state_path(app)?;
    let text = std::fs::read_to_string(p).ok()?;
    serde_json::from_str(&text).ok()
}

fn store(app: &AppHandle, s: &SavedState) -> Result<(), String> {
    let p = state_path(app).ok_or("No app data directory.")?;
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&p, serde_json::to_string_pretty(s).map_err(|e| e.to_string())?).map_err(|e| format!("Could not save the appearance backup: {e}"))
}
