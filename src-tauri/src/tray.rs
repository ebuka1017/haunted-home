//! System tray. The tray (and the game runtime) keep running when the dashboard is closed.
//! "Restore my desktop" is always present so a user can undo a reskin even if everything
//! else is paused or consent was withdrawn.

use crate::appearance;
use crate::runtime::Runtime;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

pub fn show_main(app: &AppHandle, page: Option<&str>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    let _ = app.emit_to("main", "dashboard-visibility", true);
    if let Some(p) = page {
        let _ = app.emit("navigate", p);
    }
}

pub fn build(app: &tauri::App) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let open = item("open", "Open dashboard")?;
    let stats = item("stats", "Open statistics")?;
    let pause = item("pause", "Pause effects")?;
    let resume = item("resume", "Resume effects")?;
    let scare = item("scare", "Scare me now")?;
    let disable = item("disable_creatures", "Disable all creatures")?;
    let enable = item("enable_effects", "Enable all effects")?;
    let restore = item("restore_desktop", "Restore my desktop")?;
    let quit = item("quit", "Quit")?;
    let menu = Menu::with_items(
        app,
        &[&open, &stats, &PredefinedMenuItem::separator(app)?, &pause, &resume, &scare, &disable, &enable, &PredefinedMenuItem::separator(app)?, &restore, &quit],
    )?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Halloween Desktop")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let rt = app.state::<Arc<Runtime>>();
            match event.id.as_ref() {
                "open" => show_main(app, Some("dashboard")),
                "stats" => show_main(app, Some("statistics")),
                "pause" => {
                    let s = rt.set_paused(true);
                    let _ = app.emit("settings-changed", s);
                }
                "resume" => {
                    let s = rt.set_paused(false);
                    let _ = app.emit("settings-changed", s);
                }
                "scare" => {
                    if let Err(e) = rt.trigger_scare(None) {
                        log::info!("scare not available: {e}");
                    }
                }
                "disable_creatures" => {
                    if let Err(e) = rt.set_all_creatures_enabled(false) {
                        log::error!("{e}");
                    }
                    let _ = app.emit("creatures-changed", ());
                }
                "enable_effects" => {
                    let s = rt.enable_all_effects();
                    if let Err(e) = rt.set_all_creatures_enabled(true) {
                        log::error!("{e}");
                    }
                    let _ = app.emit("settings-changed", s);
                    let _ = app.emit("creatures-changed", ());
                }
                "restore_desktop" => {
                    appearance::restore(app);
                    rt.lock().appearance_active = false;
                    let _ = app.emit("status-changed", ());
                }
                "quit" => app.exit(0),
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle(), None);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
