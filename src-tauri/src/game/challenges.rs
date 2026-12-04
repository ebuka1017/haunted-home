//! Daily challenges: a large generated pool of achievable goals, 3 distinct ones picked per
//! local day (deterministic by date), with progress computed from today's rows in SQLite.
//!
//! Each challenge has an id that encodes its goal (e.g. `cat:spider:4`, `catwep:ghost:holywater:2`)
//! so the pool never has to be held by index — a stored id reconstructs its goal, title and
//! progress query. The pool is in the hundreds of achievable combinations; picking 3 distinct
//! goal types per day means the daily set effectively never repeats.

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

#[derive(Debug, Clone, PartialEq)]
enum Goal {
    Total(u32),
    Category(String, u32),
    Weapon(String, u32),
    CategoryWeapon(String, String, u32),
    Streak(u32),
}

/// Achievable counts per dimension. Kept daily-sized on purpose: a challenge must be
/// completable in one day, so counts stay modest rather than reaching into the thousands.
const TOTAL_COUNTS: &[u32] = &[3, 4, 5, 6, 7, 8, 10, 12, 15, 18, 20, 25, 30];
const CAT_COUNTS: &[u32] = &[1, 2, 3, 4, 5, 6, 8, 10];
const WEP_COUNTS: &[u32] = &[1, 2, 3, 4, 5, 6, 8, 10];
const CATWEP_COUNTS: &[u32] = &[1, 2, 3, 4];
const STREAK_COUNTS: &[u32] = &[3, 4, 5, 6, 7, 8, 10, 12, 15];

fn category_words(cat: &str) -> (&'static str, &'static str) {
    match cat {
        "spider" => ("Squash", "spiders"),
        "cockroach" => ("Stomp", "cockroaches"),
        "ghost" => ("Banish", "ghosts"),
        "frankenstein" => ("Take down", "Frankensteins"),
        "clown" => ("Scare off", "clowns"),
        "rat" => ("Catch", "rats"),
        "zombie" => ("Put down", "zombies"),
        "doll" => ("Destroy", "dolls"),
        "monster" => ("Slay", "monsters"),
        _ => ("Eliminate", "creatures"),
    }
}

fn weapon_name(id: &str) -> String {
    builtin_weapons().into_iter().find(|w| w.id == id).map(|w| w.name).unwrap_or_else(|| id.to_string())
}

impl Goal {
    fn id(&self) -> String {
        match self {
            Goal::Total(n) => format!("total:{n}"),
            Goal::Category(c, n) => format!("cat:{c}:{n}"),
            Goal::Weapon(w, n) => format!("wep:{w}:{n}"),
            Goal::CategoryWeapon(c, w, n) => format!("catwep:{c}:{w}:{n}"),
            Goal::Streak(n) => format!("streak:{n}"),
        }
    }

    fn target(&self) -> u32 {
        match self {
            Goal::Total(n) | Goal::Streak(n) => *n,
            Goal::Category(_, n) | Goal::Weapon(_, n) => *n,
            Goal::CategoryWeapon(_, _, n) => *n,
        }
    }

    /// A single char per goal type, used to keep the daily three varied (one of each type).
    fn kind(&self) -> char {
        match self {
            Goal::Total(_) => 'T',
            Goal::Category(..) => 'C',
            Goal::Weapon(..) => 'W',
            Goal::CategoryWeapon(..) => 'X',
            Goal::Streak(_) => 'S',
        }
    }

    fn title(&self) -> String {
        match self {
            Goal::Total(n) => format!("Eliminate {n} creatures"),
            Goal::Category(c, n) => {
                let (verb, plural) = category_words(c);
                if *n == 1 {
                    let one = plural.strip_suffix('s').unwrap_or(plural);
                    format!("{verb} a {one}")
                } else {
                    format!("{verb} {n} {plural}")
                }
            }
            Goal::Weapon(w, n) => format!("Get {n} kill{} with the {}", if *n == 1 { "" } else { "s" }, weapon_name(w)),
            Goal::CategoryWeapon(c, w, n) => {
                let (_, plural) = category_words(c);
                let noun = if *n == 1 { plural.strip_suffix('s').unwrap_or(plural) } else { plural };
                format!("Kill {n} {noun} with the {}", weapon_name(w))
            }
            Goal::Streak(n) => format!("Get {n} kills in a row without missing"),
        }
    }

    fn parse(id: &str) -> Option<Goal> {
        let parts: Vec<&str> = id.split(':').collect();
        match parts.as_slice() {
            ["total", n] => Some(Goal::Total(n.parse().ok()?)),
            ["cat", c, n] => Some(Goal::Category((*c).into(), n.parse().ok()?)),
            ["wep", w, n] => Some(Goal::Weapon((*w).into(), n.parse().ok()?)),
            ["catwep", c, w, n] => Some(Goal::CategoryWeapon((*c).into(), (*w).into(), n.parse().ok()?)),
            ["streak", n] => Some(Goal::Streak(n.parse().ok()?)),
            _ => None,
        }
    }
}

/// Build the pool of challenges that make sense right now: only categories that can appear and
/// weapons the player can currently use (respecting progression).
fn generate(categories: &HashSet<String>, weapons: &[String]) -> Vec<Goal> {
    let mut pool = Vec::new();
    for &n in TOTAL_COUNTS {
        pool.push(Goal::Total(n));
    }
    for &n in STREAK_COUNTS {
        pool.push(Goal::Streak(n));
    }
    let mut cats: Vec<&String> = categories.iter().collect();
    cats.sort();
    for c in &cats {
        for &n in CAT_COUNTS {
            pool.push(Goal::Category((*c).clone(), n));
        }
    }
    for w in weapons {
        for &n in WEP_COUNTS {
            pool.push(Goal::Weapon(w.clone(), n));
        }
        for c in &cats {
            // Skip impossible combos: holy water only works on ghosts.
            if w == "holywater" && c.as_str() != "ghost" {
                continue;
            }
            for &n in CATWEP_COUNTS {
                pool.push(Goal::CategoryWeapon((*c).clone(), w.clone(), n));
            }
        }
    }
    pool
}

fn usable_weapons(lifetime_kills: u64, progression: bool) -> Vec<String> {
    builtin_weapons()
        .into_iter()
        .filter(|w| !progression || lifetime_kills >= w.unlock_kills as u64)
        .map(|w| w.id)
        .collect()
}

/// How many distinct challenges the current pool contains (for display / tests).
pub fn pool_size(categories: &HashSet<String>, lifetime_kills: u64, progression: bool) -> usize {
    generate(categories, &usable_weapons(lifetime_kills, progression)).len()
}

/// Today's challenges. `categories` are the creature categories that can currently appear.
pub fn daily<Tz: TimeZone>(conn: &Connection, now: DateTime<Tz>, lifetime_kills: u64, progression: bool, categories: &HashSet<String>) -> rusqlite::Result<Vec<Challenge>> {
    let tz = now.timezone();
    let today = now.date_naive();
    let day = today.format("%Y-%m-%d").to_string();

    let stored: Option<String> = conn.query_row("SELECT challenge_ids FROM daily_challenges WHERE day = ?1", [&day], |r| r.get(0)).optional()?;
    let ids: Vec<String> = match stored.and_then(|s| serde_json::from_str(&s).ok()) {
        Some(ids) => ids,
        None => {
            let pool = generate(categories, &usable_weapons(lifetime_kills, progression));
            let seed = today.year() as u64 * 10_000 + today.month() as u64 * 100 + today.day() as u64;
            let mut rng = rand::rngs::StdRng::seed_from_u64(seed);
            let mut order: Vec<usize> = (0..pool.len()).collect();
            order.shuffle(&mut rng);
            let mut picked: Vec<String> = Vec::new();
            let mut kinds: HashSet<char> = HashSet::new();
            for i in order {
                let g = &pool[i];
                // One of each goal type per day keeps the three varied.
                if kinds.insert(g.kind()) {
                    picked.push(g.id());
                }
                if picked.len() == 3 {
                    break;
                }
            }
            conn.execute("INSERT OR REPLACE INTO daily_challenges (day, challenge_ids) VALUES (?1, ?2)", params![day, serde_json::to_string(&picked).unwrap_or_default()])?;
            picked
        }
    };

    let from = local_midnight(&tz, today);
    let to = local_midnight(&tz, today + Duration::days(1));
    let mut out = Vec::new();
    for id in ids {
        let Some(goal) = Goal::parse(&id) else { continue };
        let target = goal.target();
        let progress = progress(conn, &goal, from, to)?;
        out.push(Challenge { id: goal.id(), title: goal.title(), target, progress: progress.min(target), done: progress >= target });
    }
    Ok(out)
}

fn progress(conn: &Connection, goal: &Goal, from: DateTime<Utc>, to: DateTime<Utc>) -> rusqlite::Result<u32> {
    let (f, t) = (fmt(from), fmt(to));
    let n: i64 = match goal {
        Goal::Total(_) => conn.query_row("SELECT COUNT(*) FROM kill_events WHERE killed_at >= ?1 AND killed_at < ?2", params![f, t], |r| r.get(0))?,
        Goal::Category(c, _) => conn.query_row(
            "SELECT COUNT(*) FROM kill_events k JOIN creature_definitions d ON d.id = k.creature_id
             WHERE d.category = ?3 AND k.killed_at >= ?1 AND k.killed_at < ?2",
            params![f, t, c],
            |r| r.get(0),
        )?,
        Goal::Weapon(w, _) => conn.query_row("SELECT COUNT(*) FROM kill_events WHERE weapon_id = ?3 AND killed_at >= ?1 AND killed_at < ?2", params![f, t, w], |r| r.get(0))?,
        Goal::CategoryWeapon(c, w, _) => conn.query_row(
            "SELECT COUNT(*) FROM kill_events k JOIN creature_definitions d ON d.id = k.creature_id
             WHERE d.category = ?3 AND k.weapon_id = ?4 AND k.killed_at >= ?1 AND k.killed_at < ?2",
            params![f, t, c, w],
            |r| r.get(0),
        )?,
        Goal::Streak(_) => return longest_streak_between(conn, &f, &t),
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
    fn pool_is_large_and_varied() {
        // Everything unlocked: the pool should be hundreds of distinct achievable challenges.
        let n = pool_size(&cats(), 10_000, true);
        assert!(n > 150, "pool unexpectedly small: {n}");
        // All ids are unique and round-trip through parse.
        let pool = generate(&cats(), &usable_weapons(10_000, true));
        let mut ids: Vec<String> = pool.iter().map(|g| g.id()).collect();
        let total = ids.len();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), total, "duplicate challenge ids");
        for g in &pool {
            assert_eq!(Goal::parse(&g.id()).as_ref(), Some(g));
        }
    }

    #[test]
    fn three_distinct_types_per_day_and_stable_within_the_day() {
        let d = db();
        let morning = London.with_ymd_and_hms(2026, 10, 31, 8, 0, 0).unwrap();
        let a = daily(&d.conn(), morning, 1000, true, &cats()).unwrap();
        assert_eq!(a.len(), 3);
        // Three different goal types (the id prefix) — varied set.
        let kinds: HashSet<&str> = a.iter().map(|c| c.id.split(':').next().unwrap()).collect();
        assert_eq!(kinds.len(), 3);
        // Unlocking more later in the day must not reshuffle today's set.
        let evening = London.with_ymd_and_hms(2026, 10, 31, 21, 0, 0).unwrap();
        let b = daily(&d.conn(), evening, 1000, true, &cats()).unwrap();
        assert_eq!(a.iter().map(|c| &c.id).collect::<Vec<_>>(), b.iter().map(|c| &c.id).collect::<Vec<_>>());
    }

    #[test]
    fn different_days_vary() {
        let d = db();
        let mut seen: HashSet<Vec<String>> = HashSet::new();
        for day in 1..=20 {
            let now = London.with_ymd_and_hms(2026, 6, day, 9, 0, 0).unwrap();
            let set: Vec<String> = daily(&d.conn(), now, 10_000, true, &cats()).unwrap().into_iter().map(|c| c.id).collect();
            seen.insert(set);
        }
        assert!(seen.len() > 12, "daily sets should vary a lot across days: {}", seen.len());
    }

    #[test]
    fn locked_weapons_and_missing_creatures_are_never_picked() {
        let d = db();
        let only_spiders: HashSet<String> = ["spider".to_string()].into();
        for day in 1..=28 {
            let now = London.with_ymd_and_hms(2026, 2, day, 12, 0, 0).unwrap();
            for c in daily(&d.conn(), now, 0, true, &only_spiders).unwrap() {
                // Only the pistol is unlocked at 0 kills, and only spiders can appear.
                if let Some(g) = Goal::parse(&c.id) {
                    match g {
                        Goal::Category(cat, _) => assert_eq!(cat, "spider"),
                        Goal::Weapon(w, _) => assert_eq!(w, "pistol"),
                        Goal::CategoryWeapon(cat, w, _) => {
                            assert_eq!(cat, "spider");
                            assert_eq!(w, "pistol");
                        }
                        Goal::Total(_) | Goal::Streak(_) => {}
                    }
                }
            }
        }
    }

    #[test]
    fn progress_counts_only_todays_matching_kills() {
        let d = db();
        let now = London.with_ymd_and_hms(2026, 10, 31, 20, 0, 0).unwrap();
        d.conn()
            .execute("INSERT INTO daily_challenges (day, challenge_ids) VALUES ('2026-10-31', '[\"cat:spider:4\",\"total:5\",\"streak:3\"]')", [])
            .unwrap();
        let kill = |id: &str, creature: &str, weapon: &str, at: &str| {
            d.insert_kill(&KillEvent { id: id.into(), creature_id: creature.into(), creature_name: creature.into(), weapon_id: weapon.into(), killed_at: at.into(), display_id: "0".into() }).unwrap();
        };
        kill("y", "spider", "pistol", "2026-10-30T22:00:00.000Z"); // yesterday (London UTC+0 on Oct 31)
        kill("a", "spider", "pistol", "2026-10-31T09:00:00.000Z");
        kill("b", "spider", "shoe", "2026-10-31T10:00:00.000Z");
        kill("c", "ghost", "holywater", "2026-10-31T11:00:00.000Z");
        for (i, o) in ["kill", "kill", "miss", "kill", "kill", "kill"].iter().enumerate() {
            d.conn()
                .execute("INSERT INTO shot_events (id, weapon_id, outcome, shot_at) VALUES (?1, 'pistol', ?2, ?3)", params![format!("s{i}"), o, format!("2026-10-31T12:00:0{i}.000Z")])
                .unwrap();
        }
        let c = daily(&d.conn(), now, 4, true, &cats()).unwrap();
        let get = |id: &str| c.iter().find(|x| x.id == id).unwrap().clone();
        assert_eq!((get("cat:spider:4").progress, get("cat:spider:4").done), (2, false));
        assert_eq!(get("total:5").progress, 3);
        assert!(get("streak:3").done, "kill,kill,miss,kill,kill,kill contains a 3-streak");
    }

    #[test]
    fn category_weapon_progress_requires_both() {
        let d = db();
        let now = London.with_ymd_and_hms(2026, 10, 31, 20, 0, 0).unwrap();
        d.conn().execute("INSERT INTO daily_challenges (day, challenge_ids) VALUES ('2026-10-31', '[\"catwep:spider:shoe:2\",\"total:3\",\"streak:3\"]')", []).unwrap();
        let kill = |id: &str, creature: &str, weapon: &str| {
            d.insert_kill(&KillEvent { id: id.into(), creature_id: creature.into(), creature_name: creature.into(), weapon_id: weapon.into(), killed_at: "2026-10-31T12:00:00.000Z".into(), display_id: "0".into() }).unwrap();
        };
        kill("a", "spider", "shoe");
        kill("b", "spider", "pistol"); // right creature, wrong weapon
        kill("c", "cockroach", "shoe"); // right weapon, wrong creature
        let c = daily(&d.conn(), now, 4, true, &cats()).unwrap();
        assert_eq!(c.iter().find(|x| x.id == "catwep:spider:shoe:2").unwrap().progress, 1);
    }
}
