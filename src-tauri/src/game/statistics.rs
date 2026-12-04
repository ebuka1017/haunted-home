//! Statistics, computed from SQLite only. Kill timestamps are stored in UTC; day, week
//! and month boundaries are taken in the user's local timezone (DST-aware: a "day" can be
//! 23 or 25 hours long).

use super::weapons::builtin_weapons;
use chrono::{DateTime, Datelike, Duration, NaiveDate, TimeZone, Utc};
use rusqlite::Connection;
use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NamedCount {
    pub id: String,
    pub name: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PeriodRecord {
    /// `YYYY-MM-DD` for a day, or `YYYY-Www` for an ISO week.
    pub period: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsSummary {
    pub today: u64,
    pub this_week: u64,
    pub this_month: u64,
    pub lifetime: u64,
    pub most_killed: Option<NamedCount>,
    pub most_effective_weapon: Option<NamedCount>,
    pub favorite_weapon: Option<NamedCount>,
    pub longest_streak: u32,
    pub best_day: Option<PeriodRecord>,
    pub best_week: Option<PeriodRecord>,
    pub total_encounters: u64,
    pub total_shots: u64,
    pub shots_on_target: u64,
    /// Fraction 0..1, `None` until at least one shot has been recorded.
    pub accuracy: Option<f32>,
    /// Always the six spec buckets: spider, cockroach, ghost, frankenstein, clown, other.
    pub creature_breakdown: Vec<NamedCount>,
    pub creature_detail: Vec<NamedCount>,
    pub weapon_breakdown: Vec<NamedCount>,
}

const FMT: &str = "%Y-%m-%dT%H:%M:%S%.3fZ";

pub(crate) fn fmt(dt: DateTime<Utc>) -> String {
    dt.format(FMT).to_string()
}

/// Longest run of kills without a miss or fizzle between two UTC timestamps (non-lethal hits
/// do not break a streak).
pub(crate) fn longest_streak_between(conn: &Connection, from: &str, to: &str) -> rusqlite::Result<u32> {
    let mut stmt = conn.prepare("SELECT outcome FROM shot_events WHERE shot_at >= ?1 AND shot_at < ?2 ORDER BY shot_at, rowid")?;
    let (mut longest, mut run) = (0u32, 0u32);
    for o in stmt.query_map([from, to], |r| r.get::<_, String>(0))?.flatten() {
        match o.as_str() {
            "kill" => {
                run += 1;
                longest = longest.max(run);
            }
            "miss" | "fizzle" => run = 0,
            _ => {}
        }
    }
    Ok(longest)
}

/// First instant of `date` in `tz`, tolerating midnight DST gaps.
pub(crate) fn local_midnight<Tz: TimeZone>(tz: &Tz, date: NaiveDate) -> DateTime<Utc> {
    let mut t = date.and_hms_opt(0, 0, 0).unwrap();
    for _ in 0..6 {
        if let Some(dt) = tz.from_local_datetime(&t).earliest() {
            return dt.with_timezone(&Utc);
        }
        t += Duration::minutes(30);
    }
    tz.from_utc_datetime(&date.and_hms_opt(0, 0, 0).unwrap()).with_timezone(&Utc)
}

fn count_between(conn: &Connection, from: DateTime<Utc>, to: DateTime<Utc>) -> rusqlite::Result<u64> {
    conn.query_row("SELECT COUNT(*) FROM kill_events WHERE killed_at >= ?1 AND killed_at < ?2", [fmt(from), fmt(to)], |r| r.get::<_, i64>(0)).map(|v| v as u64)
}

fn bucket(category: &str) -> &'static str {
    match category {
        "spider" => "spider",
        "cockroach" => "cockroach",
        "ghost" => "ghost",
        "frankenstein" => "frankenstein",
        "clown" => "clown",
        _ => "other",
    }
}

pub fn compute<Tz: TimeZone>(conn: &Connection, now: DateTime<Tz>) -> rusqlite::Result<StatsSummary> {
    let tz = now.timezone();
    let today = now.date_naive();
    let tomorrow = today + Duration::days(1);
    let week_start = today - Duration::days(today.weekday().num_days_from_monday() as i64);
    let month_start = today.with_day(1).unwrap();
    let next_month = if today.month() == 12 { NaiveDate::from_ymd_opt(today.year() + 1, 1, 1) } else { NaiveDate::from_ymd_opt(today.year(), today.month() + 1, 1) }.unwrap();

    let today_n = count_between(conn, local_midnight(&tz, today), local_midnight(&tz, tomorrow))?;
    let week_n = count_between(conn, local_midnight(&tz, week_start), local_midnight(&tz, week_start + Duration::days(7)))?;
    let month_n = count_between(conn, local_midnight(&tz, month_start), local_midnight(&tz, next_month))?;
    let lifetime = conn.query_row("SELECT COUNT(*) FROM kill_events", [], |r| r.get::<_, i64>(0))? as u64;

    // Records: group every kill by local day and ISO week.
    let mut per_day: HashMap<NaiveDate, u64> = HashMap::new();
    let mut per_week: HashMap<(i32, u32), u64> = HashMap::new();
    {
        let mut stmt = conn.prepare("SELECT killed_at FROM kill_events")?;
        for ts in stmt.query_map([], |r| r.get::<_, String>(0))?.flatten() {
            if let Ok(dt) = DateTime::parse_from_rfc3339(&ts) {
                let local = dt.with_timezone(&tz);
                *per_day.entry(local.date_naive()).or_default() += 1;
                let w = local.iso_week();
                *per_week.entry((w.year(), w.week())).or_default() += 1;
            }
        }
    }
    let best_day = per_day.iter().max_by(|a, b| a.1.cmp(b.1).then(b.0.cmp(a.0))).map(|(d, c)| PeriodRecord { period: d.format("%Y-%m-%d").to_string(), count: *c });
    let best_week = per_week.iter().max_by(|a, b| a.1.cmp(b.1).then(b.0.cmp(a.0))).map(|((y, w), c)| PeriodRecord { period: format!("{y}-W{w:02}"), count: *c });

    // Creature breakdown (joined to the definition category; deleted customs become "other").
    let mut detail: Vec<NamedCount> = Vec::new();
    let mut buckets: HashMap<&'static str, u64> = HashMap::new();
    {
        let mut stmt = conn.prepare(
            "SELECT k.creature_id, k.creature_name, COUNT(*), COALESCE(d.category, 'other')
             FROM kill_events k LEFT JOIN creature_definitions d ON d.id = k.creature_id
             GROUP BY k.creature_id, k.creature_name ORDER BY COUNT(*) DESC, k.creature_name",
        )?;
        for (id, name, n, cat) in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, String>(3)?)))?.flatten() {
            *buckets.entry(bucket(&cat)).or_default() += n as u64;
            detail.push(NamedCount { id, name, count: n as u64 });
        }
    }
    let labels = [("spider", "Spiders"), ("cockroach", "Cockroaches"), ("ghost", "Ghosts"), ("frankenstein", "Frankenstein"), ("clown", "Clowns"), ("other", "Other")];
    let creature_breakdown = labels.iter().map(|(id, name)| NamedCount { id: (*id).into(), name: (*name).into(), count: buckets.get(id).copied().unwrap_or(0) }).collect();
    let most_killed = detail.first().cloned();

    // Weapons.
    let weapon_names: HashMap<String, String> = builtin_weapons().into_iter().map(|w| (w.id, w.name)).collect();
    let name_of = |id: &str| weapon_names.get(id).cloned().unwrap_or_else(|| id.to_string());
    let mut weapon_breakdown: Vec<NamedCount> = Vec::new();
    {
        let mut stmt = conn.prepare("SELECT weapon_id, COUNT(*) FROM kill_events GROUP BY weapon_id ORDER BY COUNT(*) DESC, weapon_id")?;
        for (id, n) in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?.flatten() {
            weapon_breakdown.push(NamedCount { name: name_of(&id), id, count: n as u64 });
        }
    }

    // Shots: accuracy, favourite and most effective weapon.
    let (mut total_shots, mut on_target) = (0u64, 0u64);
    let mut per_weapon: HashMap<String, (u64, u64)> = HashMap::new(); // (shots, kills)
    {
        let mut stmt = conn.prepare("SELECT weapon_id, outcome, COUNT(*) FROM shot_events GROUP BY weapon_id, outcome")?;
        for (w, o, n) in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?)))?.flatten() {
            let n = n as u64;
            total_shots += n;
            let e = per_weapon.entry(w).or_default();
            e.0 += n;
            if o == "hit" || o == "kill" {
                on_target += n;
            }
            if o == "kill" {
                e.1 += n;
            }
        }
    }
    let favorite_weapon = per_weapon.iter().max_by(|a, b| a.1 .0.cmp(&b.1 .0).then(b.0.cmp(a.0))).map(|(id, (shots, _))| NamedCount { id: id.clone(), name: name_of(id), count: *shots });
    let most_effective_weapon = per_weapon
        .iter()
        .filter(|(_, (shots, kills))| *shots >= 3 && *kills > 0)
        .max_by(|a, b| {
            let ra = a.1 .1 as f64 / a.1 .0 as f64;
            let rb = b.1 .1 as f64 / b.1 .0 as f64;
            ra.partial_cmp(&rb).unwrap_or(std::cmp::Ordering::Equal).then(a.1 .1.cmp(&b.1 .1)).then(b.0.cmp(a.0))
        })
        .map(|(id, (_, kills))| NamedCount { id: id.clone(), name: name_of(id), count: *kills });

    let longest = longest_streak_between(conn, "", "~")?;

    let total_encounters = conn.query_row("SELECT COUNT(*) FROM encounter_events", [], |r| r.get::<_, i64>(0))? as u64;

    Ok(StatsSummary {
        today: today_n,
        this_week: week_n,
        this_month: month_n,
        lifetime,
        most_killed,
        most_effective_weapon,
        favorite_weapon,
        longest_streak: longest,
        best_day,
        best_week,
        total_encounters,
        total_shots,
        shots_on_target: on_target,
        accuracy: if total_shots > 0 { Some(on_target as f32 / total_shots as f32) } else { None },
        creature_breakdown,
        creature_detail: detail,
        weapon_breakdown,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::Database;
    use crate::game::entity::{KillEvent, ShotOutcome};
    use chrono_tz::America::New_York;
    use chrono_tz::Australia::Sydney;

    fn add(d: &Database, id: &str, creature: &str, name: &str, weapon: &str, at: &str) {
        d.insert_kill(&KillEvent { id: id.into(), creature_id: creature.into(), creature_name: name.into(), weapon_id: weapon.into(), killed_at: at.into(), display_id: "0".into() }).unwrap();
    }

    fn seeded() -> Database {
        let d = Database::open_in_memory().unwrap();
        d.seed_defaults().unwrap();
        d
    }

    #[test]
    fn empty_database_reports_real_zeroes() {
        let d = seeded();
        let s = compute(&d.conn(), Utc::now().with_timezone(&New_York)).unwrap();
        assert_eq!((s.today, s.this_week, s.this_month, s.lifetime), (0, 0, 0, 0));
        assert!(s.most_killed.is_none() && s.accuracy.is_none() && s.best_day.is_none());
        assert_eq!(s.creature_breakdown.len(), 6);
        assert!(s.creature_breakdown.iter().all(|c| c.count == 0));
    }

    #[test]
    fn daily_totals_respect_local_midnight_across_spring_forward_dst() {
        // US clocks jump forward on 2026-03-08 (that local day is 23 hours long).
        let d = seeded();
        add(&d, "1", "spider", "Furry Spider", "pistol", "2026-03-08T04:59:59.000Z"); // Mar 7 23:59:59 EST
        add(&d, "2", "spider", "Furry Spider", "pistol", "2026-03-08T05:00:00.000Z"); // Mar 8 00:00:00 EST
        add(&d, "3", "ghost", "Ghost", "holywater", "2026-03-09T03:59:59.000Z"); // Mar 8 23:59:59 EDT
        add(&d, "4", "ghost", "Ghost", "holywater", "2026-03-09T04:00:00.000Z"); // Mar 9 00:00:00 EDT
        let now = New_York.with_ymd_and_hms(2026, 3, 8, 12, 0, 0).unwrap();
        let s = compute(&d.conn(), now).unwrap();
        assert_eq!(s.today, 2, "only the two kills inside local Mar 8");
        // Week of Mon Mar 2 .. Sun Mar 8 contains kills 1, 2, 3.
        assert_eq!(s.this_week, 3);
        assert_eq!(s.this_month, 4);
        assert_eq!(s.lifetime, 4);
    }

    #[test]
    fn daily_totals_respect_fall_back_dst_25_hour_day() {
        // US clocks fall back on 2026-11-01 (25-hour day).
        let d = seeded();
        add(&d, "1", "spider", "Furry Spider", "pistol", "2026-11-01T03:59:59.000Z"); // Oct 31 23:59:59 EDT
        add(&d, "2", "spider", "Furry Spider", "pistol", "2026-11-01T04:00:00.000Z"); // Nov 1 00:00 EDT
        add(&d, "3", "spider", "Furry Spider", "pistol", "2026-11-02T04:59:59.000Z"); // Nov 1 23:59:59 EST
        add(&d, "4", "spider", "Furry Spider", "pistol", "2026-11-02T05:00:00.000Z"); // Nov 2 00:00 EST
        let now = New_York.with_ymd_and_hms(2026, 11, 1, 20, 0, 0).unwrap();
        assert_eq!(compute(&d.conn(), now).unwrap().today, 2);
    }

    #[test]
    fn month_boundaries_and_southern_hemisphere() {
        let d = seeded();
        add(&d, "1", "spider", "Furry Spider", "pistol", "2026-09-30T13:59:59.000Z"); // Sydney Sep 30 23:59 (AEST +10)
        add(&d, "2", "spider", "Furry Spider", "pistol", "2026-09-30T14:00:00.000Z"); // Sydney Oct 1 00:00 (AEST +10)
        let now = Sydney.with_ymd_and_hms(2026, 10, 15, 9, 0, 0).unwrap();
        let s = compute(&d.conn(), now).unwrap();
        assert_eq!(s.this_month, 1);
        assert_eq!(s.lifetime, 2);
    }

    #[test]
    fn breakdowns_records_and_weapon_stats_come_from_rows() {
        let d = seeded();
        add(&d, "1", "spider", "Furry Spider", "pistol", "2026-10-30T15:00:00.000Z");
        add(&d, "2", "spider", "Furry Spider", "pistol", "2026-10-31T15:00:00.000Z");
        add(&d, "3", "spider", "Furry Spider", "shoe", "2026-10-31T16:00:00.000Z");
        add(&d, "4", "cockroach", "Cockroach", "pistol", "2026-10-31T17:00:00.000Z");
        add(&d, "5", "rat", "Rat", "pistol", "2026-10-31T18:00:00.000Z");
        add(&d, "6", "ghost", "Ghost", "holywater", "2026-10-31T19:00:00.000Z");
        add(&d, "7", "deleted-custom", "Zombie", "pistol", "2026-10-31T20:00:00.000Z");
        let now = New_York.with_ymd_and_hms(2026, 10, 31, 22, 0, 0).unwrap();
        let s = compute(&d.conn(), now).unwrap();
        let count = |id: &str| s.creature_breakdown.iter().find(|c| c.id == id).unwrap().count;
        assert_eq!((count("spider"), count("cockroach"), count("ghost"), count("frankenstein"), count("clown")), (3, 1, 1, 0, 0));
        assert_eq!(count("other"), 2, "rat + deleted custom creature");
        assert_eq!(s.most_killed.as_ref().unwrap().name, "Furry Spider");
        assert_eq!(s.best_day.as_ref().unwrap(), &PeriodRecord { period: "2026-10-31".into(), count: 6 });
        assert_eq!(s.weapon_breakdown[0].id, "pistol");
        assert_eq!(s.weapon_breakdown[0].count, 5);
    }

    #[test]
    fn accuracy_streak_and_weapon_effectiveness() {
        let d = seeded();
        let shots = [
            ("pistol", ShotOutcome::Kill),
            ("pistol", ShotOutcome::Kill),
            ("pistol", ShotOutcome::Hit),
            ("pistol", ShotOutcome::Kill),
            ("pistol", ShotOutcome::Miss),
            ("shoe", ShotOutcome::Kill),
            ("shoe", ShotOutcome::Kill),
            ("shoe", ShotOutcome::Kill),
            ("holywater", ShotOutcome::Fizzle),
        ];
        for (w, o) in shots {
            d.record_shot(w, o).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        d.record_encounter("spider", "Furry Spider").unwrap();
        d.record_encounter("ghost", "Ghost").unwrap();
        let s = compute(&d.conn(), Utc::now().with_timezone(&New_York)).unwrap();
        assert_eq!(s.total_shots, 9);
        assert_eq!(s.shots_on_target, 7);
        assert!((s.accuracy.unwrap() - 7.0 / 9.0).abs() < 1e-6);
        assert_eq!(s.longest_streak, 3, "kill,kill,hit,kill is a streak of 3 before the miss");
        assert_eq!(s.favorite_weapon.as_ref().unwrap().id, "pistol");
        assert_eq!(s.most_effective_weapon.as_ref().unwrap().id, "shoe");
        assert_eq!(s.total_encounters, 2);
    }
}
