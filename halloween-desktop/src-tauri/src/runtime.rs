//! The native runtime: one game loop (~30 Hz) that owns all state and feeds the overlays.

use crate::database::{now_utc, Database};
use crate::game::challenges::{self, Challenge};
use crate::game::effects::{builtin_effects, validate_effects, EffectConfig, EffectScheduler};
use crate::game::engine::{Display, Engine, EngineEvent};
use crate::game::entity::*;
use crate::game::scheduler::{SpawnConfig, SpawnScheduler};
use crate::game::statistics::{self, StatsSummary};
use crate::game::weapons::{builtin_weapons, find_weapon, Cooldowns};
use crate::overlay::OVERLAY_PREFIX;
use crate::platform::{self, MonitorInfo};
use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const TICK: Duration = Duration::from_millis(33);
/// Kills closer together than this count as one combo.
const COMBO_WINDOW_MS: f64 = 3000.0;

pub struct RuntimeState {
    pub engine: Engine,
    pub settings: Settings,
    pub definitions: Vec<CreatureDefinition>,
    pub spawn: SpawnScheduler,
    pub effects: EffectScheduler,
    pub cooldowns: Cooldowns,
    /// Monitors that currently have an overlay window.
    pub overlay_monitors: Vec<MonitorInfo>,
    pub locked: bool,
    pub fullscreen_busy: bool,
    pub quiet: bool,
    pub kill_registered: bool,
    pub panic_registered: bool,
    pub appearance_active: bool,
    pub lifetime_kills: u64,
    last_kill_ms: f64,
    combo: u32,
    streak: u32,
}

pub struct Runtime {
    pub db: Database,
    state: Mutex<RuntimeState>,
    started: Instant,
}

/// "HH:MM" to minutes after midnight.
pub fn parse_hhmm(s: &str) -> Option<u32> {
    let (h, m) = s.trim().split_once(':')?;
    let (h, m): (u32, u32) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

/// Whether `now` falls inside a quiet-hours window that may wrap past midnight.
pub fn in_quiet_hours(start: &str, end: &str, now: chrono::NaiveTime) -> bool {
    use chrono::Timelike;
    let (Some(s), Some(e)) = (parse_hhmm(start), parse_hhmm(end)) else { return false };
    let n = now.hour() * 60 + now.minute();
    if s == e {
        false
    } else if s < e {
        n >= s && n < e
    } else {
        n >= s || n < e
    }
}

impl RuntimeState {
    /// True when nothing should be simulated or shown.
    pub fn suspended(&self) -> bool {
        self.suspend_reason().is_some()
    }

    /// Why the overlay is dormant right now, phrased for the user. `None` means it is live.
    pub fn suspend_reason(&self) -> Option<&'static str> {
        self.reason(true)
    }

    /// Like `suspend_reason`, but ignores a missing overlay window (it is being created).
    pub fn start_blocker(&self) -> Option<&'static str> {
        self.reason(false)
    }

    fn reason(&self, include_overlay: bool) -> Option<&'static str> {
        if !self.settings.accepted_intrusive {
            Some("The overlay is turned off until you accept the welcome screen.")
        } else if !self.settings.overlay_enabled {
            Some("The overlay is switched off in Desktop settings.")
        } else if self.settings.paused {
            Some("Effects are paused. Resume them first.")
        } else if self.locked {
            Some("Your PC is locked.")
        } else if self.quiet {
            Some("Quiet hours are active.")
        } else if self.settings.hide_on_fullscreen && self.fullscreen_busy {
            Some("A fullscreen app is in the foreground, so the overlay is hidden. Turn off \"Hide during fullscreen apps\" in Desktop settings to override.")
        } else if include_overlay && self.overlay_monitors.is_empty() {
            Some("The overlay window isn't running yet. Try Restart overlay in Desktop settings.")
        } else {
            None
        }
    }

    pub fn is_unlocked(&self, unlock_kills: u32) -> bool {
        !self.settings.progression_enabled || self.lifetime_kills >= unlock_kills as u64
    }

    fn snapshot(&self) -> GameSnapshot {
        GameSnapshot {
            tick: self.engine.tick(),
            tick_time: chrono::Utc::now().timestamp_millis(),
            creatures: self.engine.get_game_snapshot(),
            effects: self.effects.snapshot(),
            active_creature_count: self.engine.active_count() as u32,
            paused: self.settings.paused,
            reduced_motion: self.settings.reduced_motion,
            intensity: self.settings.intensity,
        }
    }

    pub fn reload_definitions(&mut self, defs: Vec<CreatureDefinition>) {
        self.engine.set_definitions(defs.clone());
        self.definitions = defs;
    }
}

/// Unlock messages for everything whose threshold lies in `(before, after]`.
fn newly_unlocked(defs: &[CreatureDefinition], before: u64, after: u64) -> Vec<String> {
    let crossed = |u: u32| u > 0 && (u as u64) > before && (u as u64) <= after;
    let mut out: Vec<String> = builtin_weapons().into_iter().filter(|w| crossed(w.unlock_kills)).map(|w| format!("Weapon unlocked: {}", w.name)).collect();
    out.extend(defs.iter().filter(|d| crossed(d.unlock_kills)).map(|d| format!("New creature: {}", d.name)));
    out
}

impl Runtime {
    pub fn new(db: Database) -> Self {
        if let Err(e) = validate_effects(&builtin_effects()) {
            log::error!("effect catalogue violates the photosensitivity rule: {e}");
        }
        let settings = db.load_settings();
        let definitions = db.definitions().unwrap_or_default();
        let lifetime_kills = db.lifetime_kills();
        let mut engine = Engine::new(rand::random());
        engine.set_definitions(definitions.clone());
        let state = RuntimeState {
            engine,
            settings,
            definitions,
            spawn: SpawnScheduler::new(),
            effects: EffectScheduler::new(),
            cooldowns: Cooldowns::default(),
            overlay_monitors: Vec::new(),
            locked: false,
            fullscreen_busy: false,
            quiet: false,
            kill_registered: false,
            panic_registered: false,
            appearance_active: false,
            lifetime_kills,
            last_kill_ms: f64::NEG_INFINITY,
            combo: 0,
            streak: 0,
        };
        Runtime { db, state: Mutex::new(state), started: Instant::now() }
    }

    pub fn lock(&self) -> MutexGuard<'_, RuntimeState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn real_ms(&self) -> f64 {
        self.started.elapsed().as_secs_f64() * 1000.0
    }

    // ------------------------------------------------------------ displays

    /// Tell the engine which monitors have overlays (in logical pixels).
    pub fn set_overlay_monitors(&self, monitors: Vec<MonitorInfo>) {
        let mut st = self.lock();
        let displays = monitors.iter().map(|m| {
            let (w, h) = m.logical_size();
            Display { id: m.id, w, h }
        });
        st.engine.set_displays(displays.collect());
        st.overlay_monitors = monitors;
        st.spawn.reset();
    }

    // ------------------------------------------------------------- control

    pub fn set_paused(&self, paused: bool) -> Settings {
        let mut st = self.lock();
        st.settings.paused = paused;
        st.spawn.reset();
        st.effects.reset_schedule();
        let _ = self.db.save_settings(&st.settings);
        st.settings.clone()
    }

    /// Panic key: pause and clear everything, or resume.
    pub fn toggle_pause(&self) -> Settings {
        let paused = !self.lock().settings.paused;
        self.set_paused(paused)
    }

    pub fn set_all_creatures_enabled(&self, enabled: bool) -> Result<(), String> {
        self.db.set_all_creatures_enabled(enabled).map_err(|e| e.to_string())?;
        let defs = self.db.definitions().map_err(|e| e.to_string())?;
        let mut st = self.lock();
        st.reload_definitions(defs);
        if !enabled {
            st.engine.clear();
        }
        Ok(())
    }

    pub fn enable_all_effects(&self) -> Settings {
        let mut st = self.lock();
        st.settings.effects_enabled.clear();
        st.settings.paused = false;
        st.spawn.reset();
        let _ = self.db.save_settings(&st.settings);
        st.settings.clone()
    }

    pub fn reload_definitions(&self) -> Result<(), String> {
        let defs = self.db.definitions().map_err(|e| e.to_string())?;
        self.lock().reload_definitions(defs);
        Ok(())
    }

    /// Spawn a specific creature right now (Creatures panel "summon").
    pub fn summon(&self, def_id: &str) -> Result<(), String> {
        let mut st = self.lock();
        if let Some(reason) = st.suspend_reason() {
            return Err(reason.into());
        }
        let unlock = st.definitions.iter().find(|d| d.id == def_id).map(|d| d.unlock_kills).ok_or("Unknown creature.")?;
        if !st.is_unlocked(unlock) {
            return Err(format!("This creature unlocks after {unlock} kills."));
        }
        if st.engine.active_count() >= 8 {
            return Err("Too many creatures on screen.".into());
        }
        match st.engine.spawn_creature(def_id, None) {
            Some((_, EngineEvent::Spawned { definition_id, name })) => {
                let _ = self.db.record_encounter(&definition_id, &name);
                Ok(())
            }
            _ => Err("Unknown creature.".into()),
        }
    }

    pub fn trigger_scare(&self, kind: Option<&str>) -> Result<(), String> {
        let mut guard = self.lock();
        if let Some(reason) = guard.suspend_reason() {
            return Err(reason.into());
        }
        let st = &mut *guard;
        let ids = st.engine.display_ids();
        let now = st.engine.time_ms;
        let cfg = EffectConfig {
            cooldown_sec: st.settings.random_event_cooldown_sec as f32,
            intensity: st.settings.intensity,
            reduced_motion: st.settings.reduced_motion,
            enabled: &st.settings.effects_enabled,
            display_ids: &ids,
            max_concurrent: 6,
        };
        st.effects
            .trigger_scare(kind, now, &cfg, &mut st.engine.rng)
            .map(|_| ())
            .ok_or_else(|| "That effect is not available right now (switched off, blocked by reduced motion, or already running).".to_string())
    }

    pub fn replace_settings(&self, new: Settings) {
        let mut st = self.lock();
        let old = &st.settings;
        let reschedule = old.intensity != new.intensity
            || old.spawn_min_interval_sec != new.spawn_min_interval_sec
            || old.spawn_max_interval_sec != new.spawn_max_interval_sec
            || old.paused != new.paused
            || old.random_event_cooldown_sec != new.random_event_cooldown_sec;
        st.settings = new;
        if reschedule {
            st.spawn.reset();
            st.effects.reset_schedule();
        }
    }

    pub fn status(&self) -> GameStatus {
        let st = self.lock();
        GameStatus {
            overlay_active: !st.suspended(),
            suspend_reason: st.suspend_reason().map(|s| s.to_string()),
            paused: st.settings.paused,
            intensity: st.settings.intensity,
            active_creature_count: st.engine.active_count() as u32,
            lifetime_kills: st.lifetime_kills,
            locked: st.locked,
            suspended_fullscreen: st.settings.hide_on_fullscreen && st.fullscreen_busy,
            quiet_hours: st.quiet,
            display_count: st.overlay_monitors.len() as u32,
            shortcut: st.settings.kill_shortcut.clone(),
            shortcut_registered: st.kill_registered,
            panic_shortcut: st.settings.panic_shortcut.clone(),
            panic_registered: st.panic_registered,
            appearance_active: st.appearance_active,
        }
    }

    pub fn stats(&self) -> Result<StatsSummary, String> {
        let conn = self.db.conn();
        statistics::compute(&conn, chrono::Local::now()).map_err(|e| e.to_string())
    }

    pub fn challenges(&self) -> Result<Vec<Challenge>, String> {
        let (lifetime, progression, categories) = {
            let st = self.lock();
            let cats: HashSet<String> = st.definitions.iter().filter(|d| d.enabled && d.spawn_weight > 0 && st.is_unlocked(d.unlock_kills)).map(|d| d.category.as_str().to_string()).collect();
            (st.lifetime_kills, st.settings.progression_enabled, cats)
        };
        let conn = self.db.conn();
        challenges::daily(&conn, chrono::Local::now(), lifetime, progression, &categories).map_err(|e| e.to_string())
    }

    pub fn reset_statistics(&self) -> Result<(), String> {
        self.db.reset_statistics().map_err(|e| e.to_string())?;
        let mut st = self.lock();
        st.lifetime_kills = 0;
        st.streak = 0;
        st.combo = 0;
        Ok(())
    }

    // -------------------------------------------------------------- combat

    /// Kill-hotkey handler: aim with the real cursor, apply the active weapon.
    pub fn fire(&self, app: &AppHandle) -> Option<ShotEvent> {
        let cursor = platform::cursor_position(app)?;
        let mut st = self.lock();
        if st.suspended() {
            return None;
        }
        let weapon = find_weapon(&st.settings.active_weapon_id).filter(|w| st.is_unlocked(w.unlock_kills)).or_else(|| find_weapon("pistol"))?;
        let now = self.real_ms();
        if !st.cooldowns.ready(&weapon, now) {
            return None;
        }
        let (display_id, lx, ly) = platform::locate(&st.overlay_monitors, cursor.0, cursor.1)?;
        st.cooldowns.mark(&weapon, now);

        let result = match st.settings.targeting {
            TargetingMode::Precise => st.engine.shoot(display_id, lx, ly, &weapon),
            TargetingMode::Auto => st.engine.shoot_auto(display_id, lx, ly, &weapon),
        };
        if let Err(e) = self.db.record_shot(&weapon.id, result.outcome) {
            log::error!("could not record shot: {e}");
        }
        let mut unlocked = Vec::new();
        match result.outcome {
            ShotOutcome::Kill => {
                let kill = KillEvent {
                    id: uuid::Uuid::new_v4().to_string(),
                    // The definition id keeps per-creature statistics stable across spawns.
                    creature_id: result.definition_id.clone().unwrap_or_default(),
                    creature_name: result.creature_name.clone().unwrap_or_default(),
                    weapon_id: weapon.id.clone(),
                    killed_at: now_utc(),
                    display_id: display_id.to_string(),
                };
                match self.db.insert_kill(&kill) {
                    Ok(()) => {
                        let before = st.lifetime_kills;
                        st.lifetime_kills += 1;
                        if st.settings.progression_enabled {
                            unlocked = newly_unlocked(&st.definitions, before, st.lifetime_kills);
                        }
                    }
                    Err(e) => log::error!("could not persist kill: {e}"),
                }
                st.combo = if now - st.last_kill_ms <= COMBO_WINDOW_MS { st.combo + 1 } else { 1 };
                st.last_kill_ms = now;
                st.streak += 1;
            }
            ShotOutcome::Hit => {}
            ShotOutcome::Miss | ShotOutcome::Fizzle => st.streak = 0,
        }
        let (tx, ty) = result.target.unwrap_or((lx, ly));
        let event = ShotEvent {
            display_id,
            weapon_id: weapon.id.clone(),
            from_x: lx,
            from_y: ly,
            to_x: tx,
            to_y: ty,
            outcome: result.outcome,
            creature_id: result.creature_id,
            definition_id: result.definition_id,
            category: result.category,
            combo: if result.outcome == ShotOutcome::Kill { st.combo } else { 0 },
            streak: st.streak,
            unlocked,
        };
        drop(st);
        let _ = app.emit_to(format!("{OVERLAY_PREFIX}{display_id}"), "shot", &event);
        Some(event)
    }

    // ----------------------------------------------------------- game loop

    fn step(&self, st: &mut RuntimeState, dt_ms: f64) -> GameSnapshot {
        if st.suspended() {
            if st.engine.total_count() > 0 || st.effects.active_count() > 0 {
                st.engine.clear();
                st.effects.clear();
            }
            st.spawn.reset();
            st.effects.reset_schedule();
            return st.snapshot();
        }
        let events = st.engine.update_creatures(dt_ms);
        let now = st.engine.time_ms;

        let cfg = SpawnConfig::from_settings(&st.settings);
        let candidates: Vec<(String, u32)> =
            st.definitions.iter().filter(|d| d.enabled && d.spawn_weight > 0 && st.is_unlocked(d.unlock_kills)).map(|d| (d.id.clone(), d.spawn_weight)).collect();
        let active = st.engine.active_count();
        let RuntimeState { engine, spawn, .. } = &mut *st;
        if let Some(id) = spawn.update(now, &cfg, active, &candidates, &mut engine.rng) {
            if let Some((_, EngineEvent::Spawned { definition_id, name })) = engine.spawn_creature(&id, None) {
                let _ = self.db.record_encounter(&definition_id, &name);
            }
        }

        let ids = st.engine.display_ids();
        let max_concurrent = match st.settings.intensity {
            Intensity::Low => 2,
            Intensity::Medium => 3,
            Intensity::High => 4,
        };
        let reduced = st.settings.reduced_motion;
        {
            let RuntimeState { engine, settings, effects, .. } = &mut *st;
            let ecfg = EffectConfig {
                cooldown_sec: settings.random_event_cooldown_sec as f32,
                intensity: settings.intensity,
                reduced_motion: settings.reduced_motion,
                enabled: &settings.effects_enabled,
                display_ids: &ids,
                max_concurrent,
            };
            effects.update(now, &ecfg, &mut engine.rng);

            // A clown's jump triggers a short scare on its own display.
            for ev in events {
                if let EngineEvent::ClownScare { display_id } = ev {
                    let one = [display_id];
                    let ccfg = EffectConfig { display_ids: &one, max_concurrent: 6, ..ecfg };
                    let kind = if reduced { "shadows" } else { "creature_lunge" };
                    if effects.trigger_scare(Some(kind), now, &ccfg, &mut engine.rng).is_none() {
                        effects.trigger_scare(Some("shadows"), now, &ccfg, &mut engine.rng);
                    }
                }
            }
        }
        st.snapshot()
    }

    /// Start the single game loop. Everything else only reads the state it produces.
    pub fn start_loop(self: Arc<Self>, app: AppHandle) {
        std::thread::Builder::new()
            .name("game-loop".into())
            .spawn(move || {
                let mut last = Instant::now();
                let mut last_poll = Instant::now() - Duration::from_secs(10);
                let mut last_platforms = Instant::now() - Duration::from_secs(10);
                let mut last_monitors = Instant::now();
                // Displays whose overlay was showing something on the previous tick.
                let mut had_content: HashSet<i32> = HashSet::new();
                loop {
                    std::thread::sleep(TICK);
                    let now = Instant::now();
                    let dt_ms = ((now - last).as_secs_f64() * 1000.0).clamp(1.0, 100.0);
                    last = now;

                    // OS polling happens outside the state lock.
                    if last_poll.elapsed() >= Duration::from_secs(1) {
                        last_poll = Instant::now();
                        let (locked, fullscreen) = (platform::is_session_locked(), platform::fullscreen_app_active());
                        let local = chrono::Local::now().time();
                        let fullscreen_changed = {
                            let mut st = self.lock();
                            let quiet = st.settings.quiet_hours_enabled && in_quiet_hours(&st.settings.quiet_start, &st.settings.quiet_end, local);
                            let fullscreen_changed = st.fullscreen_busy != fullscreen;
                            if st.locked != locked || fullscreen_changed || st.quiet != quiet {
                                st.locked = locked;
                                st.fullscreen_busy = fullscreen;
                                st.quiet = quiet;
                                st.spawn.reset();
                            }
                            fullscreen_changed
                        };
                        // Hide or restore the pumpkin launcher right away when a fullscreen app
                        // comes and goes, rather than at the next 3-second sync.
                        if fullscreen_changed {
                            crate::overlay::sync_in_background(&app);
                        }
                    }
                    let window_aware = {
                        let st = self.lock();
                        st.settings.window_aware && !st.suspended()
                    };
                    if window_aware && last_platforms.elapsed() >= Duration::from_millis(750) {
                        last_platforms = Instant::now();
                        let windows = platform::visible_windows();
                        let mut st = self.lock();
                        let map = platform::platforms_by_display(&st.overlay_monitors, &windows);
                        st.engine.set_platforms(map);
                    }
                    if last_monitors.elapsed() >= Duration::from_secs(3) {
                        last_monitors = Instant::now();
                        crate::overlay::sync_in_background(&app);
                    }

                    let (snapshot, ids) = {
                        let mut st = self.lock();
                        let snap = self.step(&mut st, dt_ms);
                        (snap, st.overlay_monitors.iter().map(|m| m.id).collect::<Vec<_>>())
                    };
                    // Each overlay only receives its own display's state, and idle overlays
                    // receive nothing at all (one final empty snapshot clears the canvas).
                    for id in ids {
                        let creatures: Vec<CreatureInstance> = snapshot.creatures.iter().filter(|c| c.display_id == id).cloned().collect();
                        let effects: Vec<ActiveEffect> = snapshot.effects.iter().filter(|e| e.display_id == id).cloned().collect();
                        let has = !creatures.is_empty() || !effects.is_empty();
                        if has || had_content.contains(&id) {
                            let per = GameSnapshot {
                                tick: snapshot.tick,
                                tick_time: snapshot.tick_time,
                                creatures,
                                effects,
                                active_creature_count: snapshot.active_creature_count,
                                paused: snapshot.paused,
                                reduced_motion: snapshot.reduced_motion,
                                intensity: snapshot.intensity,
                            };
                            let _ = app.emit_to(format!("{OVERLAY_PREFIX}{id}"), "game-snapshot", &per);
                        }
                        if has {
                            had_content.insert(id);
                        } else {
                            had_content.remove(&id);
                        }
                    }
                }
            })
            .expect("failed to start the game loop");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::definitions::builtin_definitions;
    use chrono::NaiveTime;

    fn at(h: u32, m: u32) -> NaiveTime {
        NaiveTime::from_hms_opt(h, m, 0).unwrap()
    }

    #[test]
    fn quiet_hours_handle_windows_that_wrap_midnight() {
        assert!(in_quiet_hours("22:00", "07:00", at(23, 30)));
        assert!(in_quiet_hours("22:00", "07:00", at(3, 0)));
        assert!(!in_quiet_hours("22:00", "07:00", at(7, 0)));
        assert!(!in_quiet_hours("22:00", "07:00", at(12, 0)));
        assert!(in_quiet_hours("09:00", "17:30", at(17, 29)));
        assert!(!in_quiet_hours("09:00", "17:30", at(17, 30)));
        assert!(!in_quiet_hours("09:00", "09:00", at(9, 0)), "an empty window is never quiet");
        assert!(!in_quiet_hours("bogus", "07:00", at(3, 0)));
        assert_eq!(parse_hhmm("24:00"), None);
    }

    #[test]
    fn unlock_messages_fire_exactly_at_the_threshold() {
        let defs = builtin_definitions();
        assert_eq!(newly_unlocked(&defs, 2, 3), vec!["Weapon unlocked: Shoe".to_string()]);
        assert!(newly_unlocked(&defs, 3, 4).is_empty());
        assert_eq!(newly_unlocked(&defs, 24, 25), vec!["New creature: Giant Furry Spider".to_string()]);
        assert!(newly_unlocked(&defs, 0, 1).is_empty(), "the pistol and spec creatures are never 'unlocked'");
    }

    #[test]
    fn locked_creatures_never_spawn_and_progression_off_unlocks_everything() {
        let db = Database::open_in_memory().unwrap();
        db.seed_defaults().unwrap();
        let rt = Runtime::new(db);
        rt.set_overlay_monitors(vec![MonitorInfo { id: 0, x: 0, y: 0, width: 1920, height: 1080, scale: 1.0, primary: true }]);
        {
            let mut st = rt.lock();
            st.settings.accepted_intrusive = true;
            st.settings.spawn_min_interval_sec = 1;
            st.settings.spawn_max_interval_sec = 2;
            st.settings.max_simultaneous = 8;
        }
        let mut seen = HashSet::new();
        for _ in 0..(30 * 600) {
            let mut st = rt.lock();
            let snap = rt.step(&mut st, 33.0);
            for c in snap.creatures {
                seen.insert(c.definition_id);
            }
        }
        assert!(!seen.contains("giant-spider") && !seen.contains("banshee"), "bonus creatures are locked at 0 kills: {seen:?}");
        assert!(seen.contains("spider"));
        let st = rt.lock();
        assert!(!st.is_unlocked(25));
        drop(st);
        rt.lock().settings.progression_enabled = false;
        assert!(rt.lock().is_unlocked(25));
    }
}
