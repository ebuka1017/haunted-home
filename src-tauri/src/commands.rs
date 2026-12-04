//! Tauri commands exposed to the dashboard. The frontend never mutates game state itself.

use crate::game::challenges::Challenge;
use crate::game::effects::builtin_effects;
use crate::game::entity::*;
use crate::game::statistics::StatsSummary;
use crate::game::weapons::{builtin_weapons, find_weapon};
use crate::runtime::{parse_hhmm, Runtime};
use crate::{overlay, shortcut};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

type Rt<'a> = State<'a, Arc<Runtime>>;

fn announce(app: &AppHandle, s: &Settings) {
    let _ = app.emit("settings-changed", s);
}

#[tauri::command]
pub fn get_settings(rt: Rt) -> Settings {
    rt.lock().settings.clone()
}

#[tauri::command]
pub fn get_status(rt: Rt) -> GameStatus {
    rt.status()
}

fn validate(s: &Settings) -> Result<(), String> {
    if s.spawn_min_interval_sec == 0 || s.spawn_min_interval_sec > s.spawn_max_interval_sec || s.spawn_max_interval_sec > 3600 {
        return Err("The minimum spawn interval must be at least 1 second and not exceed the maximum (at most 1 hour).".into());
    }
    if s.max_supported == 0 || s.max_supported > 8 {
        return Err("The maximum supported creature count must be between 1 and 8.".into());
    }
    if s.max_simultaneous == 0 || s.max_simultaneous > s.max_supported {
        return Err("Simultaneous creatures must be between 1 and the maximum supported.".into());
    }
    if !(5..=3600).contains(&s.random_event_cooldown_sec) {
        return Err("The random event cooldown must be between 5 seconds and 1 hour.".into());
    }
    if !(0.0..=1.0).contains(&s.audio_volume) {
        return Err("Volume must be between 0 and 1.".into());
    }
    if parse_hhmm(&s.quiet_start).is_none() || parse_hhmm(&s.quiet_end).is_none() {
        return Err("Quiet hours must be times like 22:00.".into());
    }
    if find_weapon(&s.active_weapon_id).is_none() {
        return Err("Unknown weapon.".into());
    }
    if s.launcher_corner > 3 {
        return Err("The launcher corner must be top left, top right, bottom left or bottom right.".into());
    }
    Ok(())
}

/// Shallow-merge `patch` into the settings. Consent flags only change via `set_consent`.
#[tauri::command]
pub fn update_settings(app: AppHandle, rt: Rt, patch: serde_json::Value) -> Result<Settings, String> {
    let old = rt.lock().settings.clone();
    let mut merged = serde_json::to_value(&old).map_err(|e| e.to_string())?;
    let (Some(target), Some(changes)) = (merged.as_object_mut(), patch.as_object()) else {
        return Err("Settings patch must be an object.".into());
    };
    for (k, v) in changes {
        if k == "acceptedIntrusive" || k == "acceptedInvasive" {
            continue;
        }
        target.insert(k.clone(), v.clone());
    }
    let new: Settings = serde_json::from_value(merged).map_err(|e| format!("Invalid settings: {e}"))?;
    validate(&new)?;

    if new.active_weapon_id != old.active_weapon_id {
        let w = find_weapon(&new.active_weapon_id).ok_or("Unknown weapon.")?;
        let st = rt.lock();
        let unlocked = !new.progression_enabled || st.lifetime_kills >= w.unlock_kills as u64;
        if !unlocked {
            return Err(format!("The {} unlocks after {} kills.", w.name, w.unlock_kills));
        }
    }
    if new.kill_shortcut != old.kill_shortcut || new.panic_shortcut != old.panic_shortcut {
        shortcut::parse(&new.kill_shortcut)?;
        if !new.panic_shortcut.trim().is_empty() {
            shortcut::parse(&new.panic_shortcut)?;
        }
        if old.accepted_intrusive {
            if let Err(e) = shortcut::register(&app, &new.kill_shortcut, &new.panic_shortcut) {
                let _ = shortcut::register(&app, &old.kill_shortcut, &old.panic_shortcut);
                return Err(e);
            }
        }
    }
    if new.autostart != old.autostart {
        let launcher = app.autolaunch();
        let r = if new.autostart { launcher.enable() } else { launcher.disable() };
        r.map_err(|e| format!("Could not change launch at startup: {e}"))?;
    }
    rt.db.save_settings(&new).map_err(|e| e.to_string())?;
    rt.replace_settings(new.clone());
    if new.hide_from_capture != old.hide_from_capture {
        overlay::apply_capture_protection(&app, new.hide_from_capture);
    }
    let launcher_changed = new.corner_launcher != old.corner_launcher
        || new.launcher_corner != old.launcher_corner
        || new.launcher_monitor != old.launcher_monitor
        || new.hide_on_fullscreen != old.hide_on_fullscreen;
    if new.overlay_enabled != old.overlay_enabled || new.multi_monitor != old.multi_monitor || launcher_changed {
        overlay::sync_in_background(&app);
    }
    announce(&app, &new);
    Ok(new)
}

/// The pumpkin launcher was clicked: bring up the dashboard.
#[tauri::command]
pub fn open_dashboard(app: AppHandle) {
    crate::tray::show_main(&app, Some("dashboard"));
}

/// The pumpkin launcher is being dragged: the OS moves it, then it snaps to a corner.
#[tauri::command]
pub fn launcher_drag_start(app: AppHandle) {
    overlay::begin_launcher_drag(&app);
}

/// Grant or withdraw consent. Withdrawing intrusive consent destroys the overlays and
/// unregisters the hotkeys immediately; withdrawing invasive consent restores the desktop.
#[tauri::command]
pub fn set_consent(app: AppHandle, rt: Rt, intrusive: bool, invasive: bool) -> Result<Settings, String> {
    let mut s = rt.lock().settings.clone();
    s.accepted_intrusive = intrusive;
    s.accepted_invasive = intrusive && invasive;
    if !s.accepted_invasive {
        s.reskin_enabled = false;
        s.reskin_wallpaper = false;
        s.reskin_system_colors = false;
        s.reskin_color_filter = false;
        s.invasive_surface_drawing = false;
    }
    rt.db.save_settings(&s).map_err(|e| e.to_string())?;
    rt.replace_settings(s.clone());
    if !s.accepted_invasive {
        crate::appearance::restore(&app);
    }
    if intrusive {
        let active = shortcut::register_resilient(&app, &s.kill_shortcut, &s.panic_shortcut);
        if active != s.kill_shortcut {
            s.kill_shortcut = active;
            let _ = rt.db.save_settings(&s);
            rt.replace_settings(s.clone());
        }
    } else {
        shortcut::unregister_all(&app);
        rt.lock().engine.clear();
    }
    overlay::sync_in_background(&app);
    announce(&app, &s);
    Ok(s)
}

#[tauri::command]
pub fn set_paused(app: AppHandle, rt: Rt, paused: bool) -> Settings {
    let s = rt.set_paused(paused);
    announce(&app, &s);
    s
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartResult {
    pub started: bool,
    /// Set when something still keeps the overlay dormant (quiet hours, for example).
    pub reason: Option<String>,
}

/// Dashboard "Start" button: resume, make sure the overlay is on, bring the first creature
/// in within seconds, then minimize the dashboard so the haunting runs in the background.
/// If something would still keep the overlay dormant, say so instead of minimizing.
#[tauri::command]
pub fn start_haunting(app: AppHandle, rt: Rt) -> Result<StartResult, String> {
    let mut s = rt.lock().settings.clone();
    s.paused = false;
    s.overlay_enabled = true;
    rt.db.save_settings(&s).map_err(|e| e.to_string())?;
    rt.replace_settings(s.clone());
    rt.lock().spawn.soon();
    overlay::sync_in_background(&app);
    announce(&app, &s);

    if let Some(reason) = rt.lock().start_blocker() {
        return Ok(StartResult { started: false, reason: Some(reason.to_string()) });
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.minimize();
    }
    let _ = app.emit_to("main", "dashboard-visibility", false);
    Ok(StartResult { started: true, reason: None })
}

#[tauri::command]
pub fn get_creature_definitions(rt: Rt) -> Result<Vec<CreatureDefinition>, String> {
    rt.db.definitions().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_creature_enabled(app: AppHandle, rt: Rt, id: String, enabled: bool) -> Result<(), String> {
    rt.db.set_creature_enabled(&id, enabled).map_err(|e| e.to_string())?;
    rt.reload_definitions()?;
    let _ = app.emit("creatures-changed", ());
    Ok(())
}

#[tauri::command]
pub fn set_creature_weight(app: AppHandle, rt: Rt, id: String, weight: u32) -> Result<(), String> {
    if weight > 1000 {
        return Err("Weight must be between 0 and 1000.".into());
    }
    rt.db.set_spawn_weight(&id, weight).map_err(|e| e.to_string())?;
    rt.reload_definitions()?;
    let _ = app.emit("creatures-changed", ());
    Ok(())
}

#[tauri::command]
pub fn summon_creature(rt: Rt, id: String) -> Result<(), String> {
    rt.summon(&id)
}

#[tauri::command]
pub fn get_weapons() -> Vec<WeaponDef> {
    builtin_weapons()
}

#[tauri::command]
pub fn get_effects() -> Vec<EffectDefinition> {
    builtin_effects()
}

#[tauri::command]
pub fn trigger_scare(rt: Rt, kind: Option<String>) -> Result<(), String> {
    rt.trigger_scare(kind.as_deref())
}

/// Rebuild the overlay windows. Useful if they failed to appear on this display setup.
#[tauri::command]
pub fn restart_overlay(app: AppHandle) {
    overlay::restart(&app);
}

/// Release the global hotkeys while the user records a new one, so Windows hands the key
/// press to the recorder instead of firing the old shortcut.
#[tauri::command]
pub fn suspend_hotkeys(app: AppHandle) {
    shortcut::unregister_all(&app);
}

/// Re-register the saved hotkeys after recording (only once consent has been given).
#[tauri::command]
pub fn resume_hotkeys(app: AppHandle, rt: Rt) -> Result<(), String> {
    let s = rt.lock().settings.clone();
    if !s.accepted_intrusive {
        return Ok(());
    }
    shortcut::register(&app, &s.kill_shortcut, &s.panic_shortcut)
}

#[tauri::command]
pub fn get_stats(rt: Rt) -> Result<StatsSummary, String> {
    rt.stats()
}

#[tauri::command]
pub fn get_challenges(rt: Rt) -> Result<Vec<Challenge>, String> {
    rt.challenges()
}

#[tauri::command]
pub fn get_recent_kills(rt: Rt, limit: Option<u32>) -> Result<Vec<KillEvent>, String> {
    rt.db.recent_kills(limit.unwrap_or(10).min(200)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reset_statistics(rt: Rt) -> Result<(), String> {
    rt.reset_statistics()
}
