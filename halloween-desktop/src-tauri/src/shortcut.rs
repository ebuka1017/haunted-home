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

/// Reject strings that would break normal typing (a bare letter key, for example).
pub fn parse(spec: &str) -> Result<Shortcut, String> {
    const MODIFIERS: [&str; 10] = ["control", "ctrl", "alt", "shift", "super", "meta", "cmd", "command", "commandorcontrol", "cmdorctrl"];
    let spec = spec.trim();
    let parts: Vec<String> = spec.split('+').map(|p| p.trim().to_lowercase()).collect();
    // Everything before the last segment is a modifier; the last segment is the key.
    let modifiers = &parts[..parts.len().saturating_sub(1)];
    if !modifiers.iter().any(|p| MODIFIERS.contains(&p.as_str())) {
        return Err("A shortcut needs at least one modifier key (Ctrl, Alt, Shift or Win/Cmd).".into());
    }
    Shortcut::from_str(spec).map_err(|e| format!("Not a valid shortcut: {e}"))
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
    fn unknown_hotkeys_have_no_action() {
        assert_eq!(action_for(&parse("Control+Alt+F12").unwrap()), None);
    }
}
