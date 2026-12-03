//! Daily challenges: three per local day, picked once (and stored) so the set stays stable,
//! with progress computed from today's rows in SQLite.

use super::statistics::{fmt, local_midnight, longest_streak_between};
use super::weapons::builtin_weapons;
use chrono::{DateTime, Datelike, Duration, TimeZone, Utc};
use rand::seq::SliceRandom;
use rand::SeedableRng;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Challenge {
    pub id: String,
    pub title: String,
    pub target: u32,
    pub progress: u32,
    pub done: bool,
}

#[derive(Clone, Copy, PartialEq)]
enum Goal {
    Total,
    Category(&'static str),
    Weapon(&'static str),
    Streak,
}

struct Template {
    id: &'static str,
    title: &'static str,
    goal: Goal,
    target: u32,
}

const fn t(id: &'static str, title: &'static str, goal: Goal, target: u32) -> Template {
    Template { id, title, goal, target }
}

const POOL: &[Template] = &[
    t("total-5", "Eliminate 5 creatures", Goal::Total, 5),
    t("total-12", "Eliminate 12 creatures", Goal::Total, 12),
    t("spiders-4", "Squash 4 spiders", Goal::Category("spider"), 4),
    t("roaches-4", "Stomp 4 cockroaches", Goal::Category("cockroach"), 4),
    t("ghosts-2", "Banish 2 ghosts", Goal::Category("ghost"), 2),
    t("frank-1", "Take down Frankenstein", Goal::Category("frankenstein"), 1),
    t("clown-1", "Send a clown packing", Goal::Category("clown"), 1),
    t("rat-1", "Catch a rat", Goal::Category("rat"), 1),
    t("shoe-3", "Get 3 kills with the shoe", Goal::Weapon("shoe"), 3),
    t("holy-1", "Dissolve a ghost with holy water", Goal::Weapon("holywater"), 1),
    t("zap-3", "Zap 3 creatures with the electric gun", Goal::Weapon("electric"), 3),
    t("fire-2", "Torch 2 creatures with the flamethrower", Goal::Weapon("flamethrower"), 2),
    t("streak-3", "Get 3 kills in a row without missing", Goal::Streak, 3),
    t("streak-6", "Get 6 kills in a row without missing", Goal::Streak, 6),
];

/// Today's challenges. `categories` are the creature categories that can currently appear.
pub fn daily<Tz: TimeZone>(conn: &Connection, now: DateTime<Tz>, lifetime_kills: u64, progression: bool, categories: &HashSet<String>) -> rusqlite::Result<Vec<Challenge>> {
    let tz = now.timezone();
    let today = now.date_naive();
    let day = today.format("%Y-%m-%d").to_string();

    let stored: Option<String> = conn.query_row("SELECT challenge_ids FROM daily_challenges WHERE day = ?1", [&day], |r| r.get(0)).optional()?;
    let ids: Vec<String> = match stored.and_then(|s| serde_json::from_str(&s).ok()) {
        Some(ids) => ids,
        None => {
            let weapons = builtin_weapons();
            let usable = |t: &Template| match t.goal {
                Goal::Category(c) => categories.contains(c),
                Goal::Weapon(w) => weapons.iter().any(|x| x.id == w && (!progression || lifetime_kills >= x.unlock_kills as u64)),
                Goal::Total | Goal::Streak => true,
            };
            let seed = today.year() as u64 * 10_000 + today.month() as u64 * 100 + today.day() as u64;
            let mut rng = rand::rngs::StdRng::seed_from_u64(seed);
            let mut pool: Vec<&Template> = POOL.iter().filter(|t| usable(t)).collect();
            pool.shuffle(&mut rng);
            let mut picked: Vec<&Template> = Vec::new();
            for t in pool {
                // At most one "total" and one "streak" challenge per day.
                let clash = picked.iter().any(|p| matches!((p.goal, t.goal), (Goal::Total, Goal::Total) | (Goal::Streak, Goal::Streak)));
                if !clash {
                    picked.push(t);
                }
                if picked.len() == 3 {
                    break;
                }
            }
            let ids: Vec<String> = picked.iter().map(|t| t.id.to_string()).collect();
            conn.execute("INSERT OR REPLACE INTO daily_challenges (day, challenge_ids) VALUES (?1, ?2)", params![day, serde_json::to_string(&ids).unwrap_or_default()])?;
            ids
        }
    };

    let from = local_midnight(&tz, today);
    let to = local_midnight(&tz, today + Duration::days(1));
    let mut out = Vec::new();
    for id in ids {
        let Some(t) = POOL.iter().find(|t| t.id == id) else { continue };
        let progress = progress(conn, t.goal, from, to)?;
        out.push(Challenge { id: t.id.into(), title: t.title.into(), target: t.target, progress: progress.min(t.target), done: progress >= t.target });
    }
    Ok(out)
}

fn progress(conn: &Connection, goal: Goal, from: DateTime<Utc>, to: DateTime<Utc>) -> rusqlite::Result<u32> {
    let (f, t) = (fmt(from), fmt(to));
    let n: i64 = match goal {
        Goal::Total => conn.query_row("SELECT COUNT(*) FROM kill_events WHERE killed_at >= ?1 AND killed_at < ?2", params![f, t], |r| r.get(0))?,
        Goal::Category(c) => conn.query_row(
            "SELECT COUNT(*) FROM kill_events k JOIN creature_definitions d ON d.id = k.creature_id
             WHERE d.category = ?3 AND k.killed_at >= ?1 AND k.killed_at < ?2",
            params![f, t, c],
            |r| r.get(0),
        )?,
        Goal::Weapon(w) => conn.query_row("SELECT COUNT(*) FROM kill_events WHERE weapon_id = ?3 AND killed_at >= ?1 AND killed_at < ?2", params![f, t, w], |r| r.get(0))?,
        Goal::Streak => return longest_streak_between(conn, &f, &t),
    };
    Ok(n as u32)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::Database;
    use crate::game::entity::KillEvent;
    use chrono_tz::Europe::London;

    fn cats() -> HashSet<String> {
        ["spider", "cockroach", "ghost", "frankenstein", "rat", "clown"].iter().map(|s| s.to_string()).collect()
    }

    fn db() -> Database {
        let d = Database::open_in_memory().unwrap();
        d.seed_defaults().unwrap();
        d
    }

    #[test]
    fn three_challenges_per_day_and_stable_within_the_day() {
        let d = db();
        let morning = London.with_ymd_and_hms(2026, 10, 31, 8, 0, 0).unwrap();
        let a = daily(&d.conn(), morning, 0, true, &cats()).unwrap();
        assert_eq!(a.len(), 3);
        // Unlocking every weapon later in the day must not reshuffle today's set.
        let evening = London.with_ymd_and_hms(2026, 10, 31, 21, 0, 0).unwrap();
        let b = daily(&d.conn(), evening, 1000, true, &cats()).unwrap();
        assert_eq!(a.iter().map(|c| &c.id).collect::<Vec<_>>(), b.iter().map(|c| &c.id).collect::<Vec<_>>());
        let ids: HashSet<_> = a.iter().map(|c| c.id.clone()).collect();
        assert_eq!(ids.len(), 3, "no duplicates");
    }

    #[test]
    fn locked_weapons_and_missing_creatures_are_never_picked() {
        let d = db();
        let only_spiders: HashSet<String> = ["spider".to_string()].into();
        for day in 1..=28 {
            let now = London.with_ymd_and_hms(2026, 2, day, 12, 0, 0).unwrap();
            for c in daily(&d.conn(), now, 0, true, &only_spiders).unwrap() {
                assert!(!["shoe-3", "holy-1", "zap-3", "fire-2", "roaches-4", "ghosts-2", "frank-1", "clown-1", "rat-1"].contains(&c.id.as_str()), "day {day}: {}", c.id);
            }
        }
    }

    #[test]
    fn progress_counts_only_todays_matching_kills() {
        let d = db();
        let now = London.with_ymd_and_hms(2026, 10, 31, 20, 0, 0).unwrap();
        d.conn().execute("INSERT INTO daily_challenges (day, challenge_ids) VALUES ('2026-10-31', '[\"spiders-4\",\"total-5\",\"streak-3\"]')", []).unwrap();
        let kill = |id: &str, creature: &str, at: &str| {
            d.insert_kill(&KillEvent { id: id.into(), creature_id: creature.into(), creature_name: creature.into(), weapon_id: "pistol".into(), killed_at: at.into(), display_id: "0".into() }).unwrap();
        };
        kill("y", "spider", "2026-10-30T22:00:00.000Z"); // yesterday (London is UTC+0 on Oct 31 after DST ended Oct 25)
        kill("a", "spider", "2026-10-31T09:00:00.000Z");
        kill("b", "spider", "2026-10-31T10:00:00.000Z");
        kill("c", "ghost", "2026-10-31T11:00:00.000Z");
        for (i, o) in ["kill", "kill", "miss", "kill", "kill", "kill"].iter().enumerate() {
            d.conn().execute("INSERT INTO shot_events (id, weapon_id, outcome, shot_at) VALUES (?1, 'pistol', ?2, ?3)", params![format!("s{i}"), o, format!("2026-10-31T12:00:0{i}.000Z")]).unwrap();
        }
        let c = daily(&d.conn(), now, 4, true, &cats()).unwrap();
        let get = |id: &str| c.iter().find(|x| x.id == id).unwrap().clone();
        assert_eq!((get("spiders-4").progress, get("spiders-4").done), (2, false));
        assert_eq!(get("total-5").progress, 3);
        assert!(get("streak-3").done, "kill,kill,miss,kill,kill,kill contains a 3-streak");
    }
}
