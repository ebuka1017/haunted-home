//! SQLite persistence (rusqlite, bundled SQLite). All kill statistics live here.

use crate::game::definitions::builtin_definitions;
use crate::game::entity::*;
use rusqlite::{params, Connection};
use std::path::Path;
use std::sync::{Mutex, MutexGuard};

const MIGRATIONS: &[&str] = &[include_str!("../migrations/001_init.sql"), include_str!("../migrations/002_challenges.sql")];

/// UTC timestamp in a fixed-width format that sorts lexicographically.
pub fn now_utc() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        Self::init(Connection::open(path)?)
    }

    pub fn open_in_memory() -> rusqlite::Result<Self> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> rusqlite::Result<Self> {
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;")?;
        Self::migrate(&mut conn)?;
        Ok(Self { conn: Mutex::new(conn) })
    }

    fn migrate(conn: &mut Connection) -> rusqlite::Result<()> {
        let current: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(current as usize) {
            let tx = conn.transaction()?;
            tx.execute_batch(sql)?;
            tx.execute_batch(&format!("PRAGMA user_version = {}", i + 1))?;
            tx.commit()?;
        }
        Ok(())
    }

    pub fn conn(&self) -> MutexGuard<'_, Connection> {
        self.conn.lock().unwrap_or_else(|e| e.into_inner())
    }

    // ------------------------------------------------------------ settings

    pub fn load_settings(&self) -> Settings {
        let conn = self.conn();
        let mut merged = match serde_json::to_value(Settings::default()) {
            Ok(serde_json::Value::Object(m)) => m,
            _ => serde_json::Map::new(),
        };
        if let Ok(mut stmt) = conn.prepare("SELECT key, value FROM user_settings") {
            if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
                for (k, v) in rows.flatten() {
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&v) {
                        // Only accept values that keep the whole struct valid.
                        let previous = merged.insert(k.clone(), val);
                        if serde_json::from_value::<Settings>(serde_json::Value::Object(merged.clone())).is_err() {
                            match previous {
                                Some(p) => merged.insert(k, p),
                                None => merged.remove(&k),
                            };
                        }
                    }
                }
            }
        }
        serde_json::from_value(serde_json::Value::Object(merged)).unwrap_or_default()
    }

    pub fn save_settings(&self, s: &Settings) -> rusqlite::Result<()> {
        let mut conn = self.conn();
        let tx = conn.transaction()?;
        if let Ok(serde_json::Value::Object(map)) = serde_json::to_value(s) {
            for (k, v) in map {
                tx.execute(
                    "INSERT INTO user_settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    params![k, v.to_string()],
                )?;
            }
        }
        tx.commit()
    }

    // --------------------------------------------------------- definitions

    /// Insert built-in creatures on first run; refresh their data on upgrades while
    /// preserving the user's enabled flag and spawn weight.
    pub fn seed_defaults(&self) -> rusqlite::Result<()> {
        let conn = self.conn();
        for def in builtin_definitions() {
            let existing: Option<(String, i64)> = conn
                .query_row("SELECT definition_json, enabled FROM creature_definitions WHERE id = ?1", params![def.id], |r| Ok((r.get(0)?, r.get(1)?)))
                .ok();
            let mut fresh = def.clone();
            if let Some((json, _)) = &existing {
                if let Ok(old) = serde_json::from_str::<CreatureDefinition>(json) {
                    fresh.spawn_weight = old.spawn_weight;
                }
            }
            let json = serde_json::to_string(&fresh).unwrap_or_default();
            if existing.is_some() {
                conn.execute(
                    "UPDATE creature_definitions SET name=?2, category=?3, asset_path=?4, behaviour=?5, definition_json=?6 WHERE id=?1 AND is_custom=0",
                    params![fresh.id, fresh.name, fresh.category.as_str(), fresh.asset_path, fresh.behaviour, json],
                )?;
            } else {
                conn.execute(
                    "INSERT INTO creature_definitions (id, name, category, asset_path, behaviour, enabled, is_custom, definition_json) VALUES (?1,?2,?3,?4,?5,1,0,?6)",
                    params![fresh.id, fresh.name, fresh.category.as_str(), fresh.asset_path, fresh.behaviour, json],
                )?;
            }
        }
        Ok(())
    }

    pub fn definitions(&self) -> rusqlite::Result<Vec<CreatureDefinition>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT definition_json, enabled FROM creature_definitions ORDER BY is_custom, rowid")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?;
        let mut out = Vec::new();
        for (json, enabled) in rows.flatten() {
            if let Ok(mut d) = serde_json::from_str::<CreatureDefinition>(&json) {
                d.enabled = enabled != 0;
                out.push(d);
            }
        }
        Ok(out)
    }

    pub fn set_creature_enabled(&self, id: &str, enabled: bool) -> rusqlite::Result<()> {
        self.conn().execute("UPDATE creature_definitions SET enabled = ?2 WHERE id = ?1", params![id, enabled as i64])?;
        Ok(())
    }

    pub fn set_all_creatures_enabled(&self, enabled: bool) -> rusqlite::Result<()> {
        self.conn().execute("UPDATE creature_definitions SET enabled = ?1", params![enabled as i64])?;
        Ok(())
    }

    pub fn set_spawn_weight(&self, id: &str, weight: u32) -> rusqlite::Result<()> {
        let conn = self.conn();
        let json: String = conn.query_row("SELECT definition_json FROM creature_definitions WHERE id = ?1", params![id], |r| r.get(0))?;
        if let Ok(mut def) = serde_json::from_str::<CreatureDefinition>(&json) {
            def.spawn_weight = weight;
            conn.execute("UPDATE creature_definitions SET definition_json = ?2 WHERE id = ?1", params![id, serde_json::to_string(&def).unwrap_or(json)])?;
        }
        Ok(())
    }

    pub fn upsert_definition(&self, def: &CreatureDefinition) -> rusqlite::Result<()> {
        let json = serde_json::to_string(def).unwrap_or_default();
        self.conn().execute(
            "INSERT INTO creature_definitions (id, name, category, asset_path, behaviour, enabled, is_custom, definition_json)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, category=excluded.category, asset_path=excluded.asset_path,
               behaviour=excluded.behaviour, enabled=excluded.enabled, definition_json=excluded.definition_json",
            params![def.id, def.name, def.category.as_str(), def.asset_path, def.behaviour, def.enabled as i64, def.is_custom as i64, json],
        )?;
        Ok(())
    }

    /// Only custom creatures can be deleted; built-ins are protected.
    pub fn delete_custom_definition(&self, id: &str) -> rusqlite::Result<usize> {
        self.conn().execute("DELETE FROM creature_definitions WHERE id = ?1 AND is_custom = 1", params![id])
    }

    // ------------------------------------------------------------- events

    pub fn insert_kill(&self, k: &KillEvent) -> rusqlite::Result<()> {
        self.conn().execute(
            "INSERT INTO kill_events (id, creature_id, creature_name, weapon_id, killed_at, display_id) VALUES (?1,?2,?3,?4,?5,?6)",
            params![k.id, k.creature_id, k.creature_name, k.weapon_id, k.killed_at, k.display_id],
        )?;
        Ok(())
    }

    pub fn record_shot(&self, weapon_id: &str, outcome: ShotOutcome) -> rusqlite::Result<()> {
        let o = match outcome {
            ShotOutcome::Miss => "miss",
            ShotOutcome::Hit => "hit",
            ShotOutcome::Kill => "kill",
            ShotOutcome::Fizzle => "fizzle",
        };
        self.conn().execute(
            "INSERT INTO shot_events (id, weapon_id, outcome, shot_at) VALUES (?1,?2,?3,?4)",
            params![uuid::Uuid::new_v4().to_string(), weapon_id, o, now_utc()],
        )?;
        Ok(())
    }

    pub fn record_encounter(&self, creature_id: &str, name: &str) -> rusqlite::Result<()> {
        self.conn().execute(
            "INSERT INTO encounter_events (id, creature_id, creature_name, spawned_at) VALUES (?1,?2,?3,?4)",
            params![uuid::Uuid::new_v4().to_string(), creature_id, name, now_utc()],
        )?;
        Ok(())
    }

    pub fn lifetime_kills(&self) -> u64 {
        self.conn().query_row("SELECT COUNT(*) FROM kill_events", [], |r| r.get::<_, i64>(0)).unwrap_or(0) as u64
    }

    pub fn recent_kills(&self, limit: u32) -> rusqlite::Result<Vec<KillEvent>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT id, creature_id, creature_name, weapon_id, killed_at, display_id FROM kill_events ORDER BY killed_at DESC, rowid DESC LIMIT ?1")?;
        let rows = stmt.query_map(params![limit], |r| {
            Ok(KillEvent { id: r.get(0)?, creature_id: r.get(1)?, creature_name: r.get(2)?, weapon_id: r.get(3)?, killed_at: r.get(4)?, display_id: r.get(5)? })
        })?;
        Ok(rows.flatten().collect())
    }

    pub fn reset_statistics(&self) -> rusqlite::Result<()> {
        self.conn().execute_batch("DELETE FROM kill_events; DELETE FROM shot_events; DELETE FROM encounter_events;")
    }

    // -------------------------------------------------------------- assets

    pub fn insert_asset(&self, id: &str, name: &str, file_path: &str, asset_type: &str) -> rusqlite::Result<()> {
        self.conn().execute(
            "INSERT INTO assets (id, name, file_path, asset_type, created_at) VALUES (?1,?2,?3,?4,?5)",
            params![id, name, file_path, asset_type, now_utc()],
        )?;
        Ok(())
    }

    pub fn asset_path(&self, id: &str) -> rusqlite::Result<Option<String>> {
        use rusqlite::OptionalExtension;
        self.conn().query_row("SELECT file_path FROM assets WHERE id = ?1", params![id], |r| r.get(0)).optional()
    }

    pub fn delete_asset(&self, id: &str) -> rusqlite::Result<()> {
        self.conn().execute("DELETE FROM assets WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn is_custom(&self, id: &str) -> bool {
        self.conn().query_row("SELECT is_custom FROM creature_definitions WHERE id = ?1", params![id], |r| r.get::<_, i64>(0)).map(|v| v != 0).unwrap_or(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    fn kill(id: &str, at: &str) -> KillEvent {
        KillEvent { id: id.into(), creature_id: "spider".into(), creature_name: "Furry Spider".into(), weapon_id: "pistol".into(), killed_at: at.into(), display_id: "0".into() }
    }

    #[test]
    fn migrations_create_all_tables_and_are_idempotent() {
        let d = db();
        {
            let mut conn = d.conn();
            Database::migrate(&mut conn).unwrap();
            Database::migrate(&mut conn).unwrap();
            let tables: Vec<String> = conn
                .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
                .unwrap()
                .query_map([], |r| r.get(0))
                .unwrap()
                .flatten()
                .collect();
            for t in ["kill_events", "creature_definitions", "user_settings", "assets", "shot_events", "encounter_events"] {
                assert!(tables.contains(&t.to_string()), "missing table {t}");
            }
            let v: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
            assert_eq!(v, MIGRATIONS.len() as i64);
        }
    }

    #[test]
    fn settings_round_trip_and_survive_reopen() {
        let dir = std::env::temp_dir().join(format!("hd-test-{}", uuid::Uuid::new_v4()));
        let path = dir.join("test.db");
        {
            let d = Database::open(&path).unwrap();
            let mut s = d.load_settings();
            assert_eq!(s.kill_shortcut, "CommandOrControl+Shift+K");
            s.intensity = Intensity::High;
            s.kill_shortcut = "Control+Alt+Shift+K".into();
            s.accepted_intrusive = true;
            s.effects_enabled.insert("fog".into(), false);
            d.save_settings(&s).unwrap();
        }
        let d = Database::open(&path).unwrap();
        let s = d.load_settings();
        assert_eq!(s.intensity, Intensity::High);
        assert_eq!(s.kill_shortcut, "Control+Alt+Shift+K");
        assert!(s.accepted_intrusive);
        assert_eq!(s.effects_enabled.get("fog"), Some(&false));
        drop(d);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn corrupt_setting_value_falls_back_to_default_for_that_key_only() {
        let d = db();
        d.conn().execute("INSERT INTO user_settings (key, value) VALUES ('intensity', '\"banana\"')", []).unwrap();
        d.conn().execute("INSERT INTO user_settings (key, value) VALUES ('audio', 'false')", []).unwrap();
        let s = d.load_settings();
        assert_eq!(s.intensity, Intensity::Low);
        assert!(!s.audio);
    }

    #[test]
    fn seeding_is_idempotent_and_preserves_user_choices() {
        let d = db();
        d.seed_defaults().unwrap();
        d.seed_defaults().unwrap();
        let defs = d.definitions().unwrap();
        assert_eq!(defs.len(), builtin_definitions().len());
        d.set_creature_enabled("ghost", false).unwrap();
        d.set_spawn_weight("spider", 77).unwrap();
        d.seed_defaults().unwrap();
        let defs = d.definitions().unwrap();
        assert!(!defs.iter().find(|x| x.id == "ghost").unwrap().enabled);
        assert_eq!(defs.iter().find(|x| x.id == "spider").unwrap().spawn_weight, 77);
    }

    #[test]
    fn custom_creatures_can_be_added_and_deleted_but_builtins_are_protected() {
        let d = db();
        d.seed_defaults().unwrap();
        let mut custom = builtin_definitions().remove(0);
        custom.id = "custom-zombie".into();
        custom.name = "Zombie".into();
        custom.is_custom = true;
        d.upsert_definition(&custom).unwrap();
        assert!(d.definitions().unwrap().iter().any(|x| x.id == "custom-zombie" && x.is_custom));
        assert_eq!(d.delete_custom_definition("spider").unwrap(), 0);
        assert_eq!(d.delete_custom_definition("custom-zombie").unwrap(), 1);
        assert!(!d.definitions().unwrap().iter().any(|x| x.id == "custom-zombie"));
    }

    #[test]
    fn kills_persist_and_reset_clears_statistics() {
        let d = db();
        d.insert_kill(&kill("a", "2026-10-31T10:00:00.000Z")).unwrap();
        d.insert_kill(&kill("b", "2026-10-31T11:00:00.000Z")).unwrap();
        assert_eq!(d.lifetime_kills(), 2);
        assert!(d.insert_kill(&kill("a", "2026-10-31T12:00:00.000Z")).is_err(), "duplicate id must be rejected");
        assert_eq!(d.recent_kills(10).unwrap()[0].id, "b");
        d.record_shot("pistol", ShotOutcome::Miss).unwrap();
        d.record_encounter("spider", "Furry Spider").unwrap();
        d.reset_statistics().unwrap();
        assert_eq!(d.lifetime_kills(), 0);
        let shots: i64 = d.conn().query_row("SELECT COUNT(*) FROM shot_events", [], |r| r.get(0)).unwrap();
        assert_eq!(shots, 0);
    }
}
