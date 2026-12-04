//! Commands for the OS reskin and the panic "Restore my desktop" action.

use crate::appearance::{self, ApplyOptions};
use crate::runtime::Runtime;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};

type Rt<'a> = State<'a, Arc<Runtime>>;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Wallpaper {
    pub id: String,
    pub name: String,
}

/// Bundled wallpapers live next to the executable under resources/wallpapers.
fn wallpaper_file(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Unknown wallpaper.".into());
    }
    let dir = app.path().resource_dir().map_err(|e| e.to_string())?.join("resources/wallpapers");
    let path = dir.join(format!("{id}.png"));
    if path.exists() {
        Ok(path)
    } else {
        Err("That wallpaper is not installed.".into())
    }
}

#[tauri::command]
pub fn list_wallpapers() -> Vec<Wallpaper> {
    vec![
        Wallpaper { id: "blood-moon".into(), name: "Blood Moon".into() },
        Wallpaper { id: "haunted-hill".into(), name: "Haunted Hill".into() },
        Wallpaper { id: "cobweb".into(), name: "Cobwebs".into() },
    ]
}

/// Apply the reskin from the current settings. Requires invasive consent.
#[tauri::command]
pub fn apply_appearance(app: AppHandle, rt: Rt) -> Result<(), String> {
    let s = rt.lock().settings.clone();
    if !s.accepted_invasive {
        return Err("Turn on the desktop reskin consent in Settings first.".into());
    }
    if !s.reskin_enabled {
        return Err("The reskin is switched off.".into());
    }
    let wallpaper = if s.reskin_wallpaper {
        match &s.wallpaper_id {
            Some(id) => Some(wallpaper_file(&app, id)?.to_string_lossy().into_owned()),
            None => return Err("Choose a wallpaper first.".into()),
        }
    } else {
        None
    };
    appearance::apply(&app, ApplyOptions { system_colors: s.reskin_system_colors, wallpaper })?;
    rt.lock().appearance_active = true;
    let _ = app.emit("status-changed", ());
    Ok(())
}

/// Panic restore: undo every system change immediately. Safe to call any time.
#[tauri::command]
pub fn restore_appearance(app: AppHandle, rt: Rt) -> Result<(), String> {
    appearance::restore(&app);
    rt.lock().appearance_active = false;
    let _ = app.emit("status-changed", ());
    Ok(())
}
