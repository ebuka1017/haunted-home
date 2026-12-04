//! Halloween Desktop - native runtime entry point.

mod appearance;
mod appearance_commands;
mod commands;
mod database;
mod game;
mod overlay;
mod platform;
mod runtime;
mod shortcut;
mod tray;
mod workshop;

use database::Database;
use runtime::Runtime;
use std::sync::Arc;
use tauri::{Manager, WindowEvent};
use tauri_plugin_global_shortcut::ShortcutState;

/// True when the process was started only to undo a reskin (`--restore-appearance`),
/// typically from a shortcut a user keeps for emergencies.
fn wants_restore_only() -> bool {
    std::env::args().any(|a| a == "--restore-appearance")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // A second launch with the restore flag (e.g. a desktop shortcut) acts as a
            // panic button even while the first instance is busy.
            if argv.iter().any(|a| a == "--restore-appearance") {
                appearance::restore(app);
                if let Some(rt) = app.try_state::<Arc<Runtime>>() {
                    rt.lock().appearance_active = false;
                }
            }
            tray::show_main(app, None);
        }))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    match shortcut::action_for(shortcut) {
                        Some(shortcut::Action::Kill) => {
                            let app = app.clone();
                            // Cursor reads and DB writes must not block the shortcut thread.
                            std::thread::spawn(move || {
                                app.state::<Arc<Runtime>>().fire(&app);
                            });
                        }
                        Some(shortcut::Action::Panic) => {
                            let rt = app.state::<Arc<Runtime>>();
                            let s = rt.toggle_pause();
                            let _ = tauri::Emitter::emit(app, "settings-changed", s);
                        }
                        None => {}
                    }
                })
                .build(),
        )
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let db = Database::open(&dir.join("halloween.db"))?;
            db.seed_defaults()?;
            let rt = Arc::new(Runtime::new(db));
            app.manage(rt.clone());

            // Honour `--restore-appearance` even on a cold start, before anything else.
            if wants_restore_only() {
                appearance::restore(&app.handle().clone());
            }
            rt.lock().appearance_active = appearance::is_active(&app.handle().clone());

            tray::build(app)?;

            let handle = app.handle().clone();
            let settings = rt.lock().settings.clone();
            if settings.accepted_intrusive {
                let active = shortcut::register_resilient(&handle, &settings.kill_shortcut, &settings.panic_shortcut);
                if active != settings.kill_shortcut {
                    // Persist the recovered shortcut so the dashboard shows what actually works.
                    let mut s = settings.clone();
                    s.kill_shortcut = active;
                    let _ = rt.db.save_settings(&s);
                    rt.replace_settings(s);
                }
                overlay::sync_in_background(&handle);
            }
            rt.start_loop(handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the dashboard hides it; the runtime keeps going from the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                    let _ = tauri::Emitter::emit_to(window, "main", "dashboard-visibility", false);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::get_status,
            commands::update_settings,
            commands::set_consent,
            commands::set_paused,
            commands::start_haunting,
            commands::open_dashboard,
            commands::launcher_drag_start,
            commands::get_creature_definitions,
            commands::set_creature_enabled,
            commands::set_creature_weight,
            commands::summon_creature,
            commands::get_weapons,
            commands::get_effects,
            commands::trigger_scare,
            commands::restart_overlay,
            commands::suspend_hotkeys,
            commands::resume_hotkeys,
            commands::get_stats,
            commands::get_challenges,
            commands::get_recent_kills,
            commands::reset_statistics,
            workshop::import_sprite,
            workshop::get_asset,
            workshop::save_custom_creature,
            workshop::delete_custom_creature,
            appearance_commands::list_wallpapers,
            appearance_commands::apply_appearance,
            appearance_commands::restore_appearance,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Halloween Desktop");
}
