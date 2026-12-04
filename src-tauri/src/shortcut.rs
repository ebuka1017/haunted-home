//! Global hotkeys: the kill key (fire at the creature under the cursor) and the panic key
//! (pause and hide everything). They only work after consent has been given.

use crate::runtime::Runtime;
use std::str::FromStr;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Kill,
    Panic,
}

/// Registered hotkey ids and what they do.
static ACTIONS: Mutex<Vec<(u32, Action)>> = Mutex::new(Vec::new());

/// Combinations a global hotkey must never take over. Registering one would steal it from
/// every other app (a global Ctrl+C would break copy everywhere) or clash with Windows.
const RESERVED: &[(&str, &str)] = &[
    ("Control+KeyC", "Ctrl+C is Copy in every app."),
    ("Control+KeyV", "Ctrl+V is Paste in every app."),
    ("Control+KeyX", "Ctrl+X is Cut in every app."),
    ("Control+KeyZ", "Ctrl+Z is Undo in every app."),
    ("Control+KeyY", "Ctrl+Y is Redo in most apps."),
    ("Control+KeyA", "Ctrl+A is Select all in every app."),
    ("Control+KeyS", "Ctrl+S is Save in most apps."),
    ("Control+KeyF", "Ctrl+F is Find in most apps."),
    ("Control+KeyP", "Ctrl+P is Print in most apps."),
    ("Control+KeyW", "Ctrl+W closes tabs and windows."),
    ("Control+KeyT", "Ctrl+T opens a new tab."),
    ("Control+KeyN", "Ctrl+N opens a new window."),
    ("Control+KeyO", "Ctrl+O opens files."),
    ("Control+Shift+Escape", "Ctrl+Shift+Esc opens Task Manager."),
    ("Alt+F4", "Alt+F4 closes windows."),
    ("Alt+Tab", "Alt+Tab switches windows."),
    ("Super+KeyL", "Win+L locks your PC."),
    ("Super+KeyD", "Win+D shows the desktop."),
    ("Super+KeyE", "Win+E opens File Explorer."),
    ("Super+KeyR", "Win+R opens Run."),
    ("Super+KeyG", "Win+G opens the Game Bar."),
    ("Super+KeyV", "Win+V opens clipboard history."),
    ("Super+Tab", "Win+Tab opens Task View."),
    ("Super+Period", "Win+. opens the emoji panel."),
    ("Super+Shift+KeyS", "Win+Shift+S takes a screenshot."),
    ("Super+Alt+KeyK", "Win+Alt+K mutes your microphone in Windows 11."),
    ("Super+Alt+KeyR", "Win+Alt+R starts a Game Bar recording."),
];

/// Why `shortcut` is off-limits, if it is.
pub fn reserved_reason(shortcut: &Shortcut) -> Option<&'static str> {
    RESERVED.iter().find(|(spec, _)| Shortcut::from_str(spec).map(|r| r.id() == shortcut.id()).unwrap_or(false)).map(|(_, why)| *why)
}

/// Reject strings that would break normal typing (a bare letter key) or that other apps
/// and Windows rely on (Ctrl+C, Win+L, ...).
pub fn parse(spec: &str) -> Result<Shortcut, String> {
    const MODIFIERS: [&str; 10] = ["control", "ctrl", "alt", "shift", "super", "meta", "cmd", "command", "commandorcontrol", "cmdorctrl"];
    let spec = spec.trim();
    let parts: Vec<String> = spec.split('+').map(|p| p.trim().to_lowercase()).collect();
    // Everything before the last segment is a modifier; the last segment is the key.
    let modifiers = &parts[..parts.len().saturating_sub(1)];
    if !modifiers.iter().any(|p| MODIFIERS.contains(&p.as_str())) {
        return Err("A shortcut needs at least one modifier key (Ctrl, Alt, Shift or Win) plus another key.".into());
    }
    let shortcut = Shortcut::from_str(spec).map_err(|e| format!("Not a valid shortcut: {e}"))?;
    if let Some(why) = reserved_reason(&shortcut) {
        return Err(format!("{why} Pick a combination your other apps don't use."));
    }
    Ok(shortcut)
}

pub fn action_for(shortcut: &Shortcut) -> Option<Action> {
    let actions = ACTIONS.lock().ok()?;
    actions.iter().find(|(id, _)| *id == shortcut.id()).map(|(_, a)| *a)
}

/// Register the kill and panic hotkeys, replacing any previous ones. An empty panic spec
/// disables the panic key. Errors name the hotkey that the OS refused.
pub fn register(app: &AppHandle, kill: &str, panic: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut actions = Vec::new();
    let mut errors = Vec::new();

    let kill_key = parse(kill);
    let kill_ok = match &kill_key {
        Ok(k) => match gs.register(*k) {
            Ok(()) => {
                actions.push((k.id(), Action::Kill));
                true
            }
            Err(e) => {
                errors.push(format!("Could not register the kill key {kill}: {e}. Another program or Windows may already use it."));
                false
            }
        },
        Err(e) => {
            errors.push(e.clone());
            false
        }
    };

    let panic_ok = if panic.trim().is_empty() {
        false
    } else {
        match parse(panic) {
            Ok(p) if kill_key.as_ref().map(|k| k.id() == p.id()).unwrap_or(false) => {
                errors.push("The panic key must be different from the kill key.".into());
                false
            }
            Ok(p) => match gs.register(p) {
                Ok(()) => {
                    actions.push((p.id(), Action::Panic));
                    true
                }
                Err(e) => {
                    errors.push(format!("Could not register the panic key {panic}: {e}."));
                    false
                }
            },
            Err(e) => {
                errors.push(e);
                false
            }
        }
    };

    if let Ok(mut a) = ACTIONS.lock() {
        *a = actions;
    }
    if let Some(rt) = app.try_state::<Arc<Runtime>>() {
        let mut st = rt.lock();
        st.kill_registered = kill_ok;
        st.panic_registered = panic_ok;
    }
    if errors.is_empty() { Ok(()) } else { Err(errors.join(" ")) }
}

/// The safe out-of-the-box kill shortcut.
pub const DEFAULT_KILL: &str = "CommandOrControl+Shift+KeyK";

/// Register the saved hotkeys, but if the kill key cannot be registered (for example an old
/// setting that is now reserved, or one another app grabbed), fall back to the default so the
/// player is never left without a working kill key. Returns the kill spec that ended up active
/// so the caller can persist the change.
pub fn register_resilient(app: &AppHandle, kill: &str, panic: &str) -> String {
    let _ = register(app, kill, panic);
    let registered = || app.try_state::<Arc<Runtime>>().map(|rt| rt.lock().kill_registered).unwrap_or(false);
    if registered() {
        return kill.to_string();
    }
    if kill != DEFAULT_KILL {
        log::warn!("kill shortcut {kill} could not be registered; falling back to the default");
        let _ = register(app, DEFAULT_KILL, panic);
        if registered() {
            return DEFAULT_KILL.to_string();
        }
    }
    kill.to_string()
}

pub fn unregister_all(app: &AppHandle) {
    let _ = app.global_shortcut().unregister_all();
    if let Ok(mut a) = ACTIONS.lock() {
        a.clear();
    }
    if let Some(rt) = app.try_state::<Arc<Runtime>>() {
        let mut st = rt.lock();
        st.kill_registered = false;
        st.panic_registered = false;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_and_alternative_shortcuts_parse() {
        for s in ["CommandOrControl+Shift+K", "CommandOrControl+Alt+Shift+H", "Control+Alt+Shift+K", "Alt+F9", "Control+Shift+KeyK", "Super+Alt+J"] {
            assert!(parse(s).is_ok(), "{s} should parse");
        }
    }

    #[test]
    fn bare_keys_and_garbage_are_rejected() {
        for s in ["K", "F9", "", "Shift", "Control+Alt+Banana"] {
            assert!(parse(s).is_err(), "{s} should be rejected");
        }
    }

    #[test]
    fn equivalent_spellings_map_to_the_same_hotkey() {
        assert_eq!(parse("Control+Shift+K").unwrap().id(), parse("control+shift+KeyK").unwrap().id());
    }

    #[test]
    fn combinations_other_apps_and_windows_rely_on_are_refused() {
        for s in ["Control+KeyC", "Ctrl+V", "CommandOrControl+Z", "Alt+F4", "Super+KeyL", "Super+Alt+KeyK", "Control+Shift+Escape"] {
            let e = parse(s).unwrap_err();
            assert!(e.contains("Pick a combination"), "{s}: {e}");
        }
        // Adding a modifier makes an everyday combination safe again.
        assert!(parse("Control+Shift+KeyC").is_ok());
    }

    #[test]
    fn every_reserved_entry_parses() {
        for (spec, _) in RESERVED {
            assert!(Shortcut::from_str(spec).is_ok(), "{spec} must be a valid accelerator or the block silently fails");
        }
    }

    #[test]
    fn unknown_hotkeys_have_no_action() {
        assert_eq!(action_for(&parse("Control+Alt+F12").unwrap()), None);
    }
}
