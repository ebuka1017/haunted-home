//! Random, weighted, capped, intensity-aware creature spawn scheduler.

use super::entity::{Intensity, Settings};
use rand::rngs::StdRng;
use rand::Rng;

#[derive(Debug, Clone, Copy)]
pub struct SpawnConfig {
    pub min_sec: f32,
    pub max_sec: f32,
    pub cap: usize,
}

impl SpawnConfig {
    pub fn from_settings(s: &Settings) -> Self {
        let factor = match s.intensity {
            Intensity::Low => 1.0,
            Intensity::Medium => 0.6,
            Intensity::High => 0.35,
        };
        let lo = s.spawn_min_interval_sec.max(1) as f32;
        let hi = (s.spawn_max_interval_sec as f32).max(lo + 1.0);
        let supported = s.max_supported.clamp(1, 8) as usize;
        let base_cap = (s.max_simultaneous.max(1) as usize).min(supported);
        let cap = match s.intensity {
            Intensity::High => (base_cap + 2).min(supported),
            _ => base_cap,
        };
        SpawnConfig { min_sec: lo * factor, max_sec: hi * factor, cap }
    }
}

pub struct SpawnScheduler {
    next_at_ms: Option<f64>,
    first_spawn_done: bool,
}

impl SpawnScheduler {
    pub fn new() -> Self {
        Self { next_at_ms: None, first_spawn_done: false }
    }

    /// Forget the pending timer (call on pause/resume, lock/unlock, setting changes).
    pub fn reset(&mut self) {
        self.next_at_ms = None;
    }

    /// Bring the next appearance forward to within a few seconds (the dashboard's Start).
    pub fn soon(&mut self) {
        self.next_at_ms = None;
        self.first_spawn_done = false;
    }

    pub fn next_in_ms(&self, now_ms: f64) -> Option<f64> {
        self.next_at_ms.map(|n| (n - now_ms).max(0.0))
    }

    /// Returns the definition id to spawn now, if any. Candidates are `(id, weight)` of
    /// enabled creatures only.
    pub fn update(&mut self, now_ms: f64, cfg: &SpawnConfig, active: usize, candidates: &[(String, u32)], rng: &mut StdRng) -> Option<String> {
        let next = match self.next_at_ms {
            Some(n) => n,
            None => {
                // The very first appearance after start-up comes quickly so the user can
                // see that the app is alive; everything after that uses the configured range.
                let wait_sec = if self.first_spawn_done {
                    rng.gen_range(cfg.min_sec..cfg.max_sec.max(cfg.min_sec + 0.01))
                } else {
                    rng.gen_range(6.0..12.0)
                };
                self.next_at_ms = Some(now_ms + wait_sec as f64 * 1000.0);
                return None;
            }
        };
        if now_ms < next {
            return None;
        }
        if active >= cfg.cap {
            self.next_at_ms = Some(now_ms + 2000.0);
            return None;
        }
        self.next_at_ms = None;
        self.first_spawn_done = true;
        weighted_pick(candidates, rng)
    }
}

impl Default for SpawnScheduler {
    fn default() -> Self {
        Self::new()
    }
}

pub fn weighted_pick(candidates: &[(String, u32)], rng: &mut StdRng) -> Option<String> {
    let total: u32 = candidates.iter().map(|c| c.1).sum();
    if total == 0 {
        return None;
    }
    let mut roll = rng.gen_range(0..total);
    for (id, w) in candidates {
        if roll < *w {
            return Some(id.clone());
        }
        roll -= *w;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::SeedableRng;
    use std::collections::HashMap;

    fn cands() -> Vec<(String, u32)> {
        vec![("spider".into(), 30), ("cockroach".into(), 25), ("ghost".into(), 20), ("frankenstein".into(), 10), ("rat".into(), 5), ("clown".into(), 5)]
    }

    #[test]
    fn intervals_fall_within_configured_range_after_first_spawn() {
        let cfg = SpawnConfig::from_settings(&Settings::default());
        assert_eq!((cfg.min_sec, cfg.max_sec, cfg.cap), (20.0, 90.0, 3));
        let mut rng = StdRng::seed_from_u64(1);
        let mut s = SpawnScheduler::new();
        let mut now = 0.0;
        let mut last_spawn = 0.0;
        let mut gaps = Vec::new();
        let mut spawns = 0;
        while spawns < 40 {
            if s.update(now, &cfg, 0, &cands(), &mut rng).is_some() {
                if spawns > 0 {
                    gaps.push((now - last_spawn) / 1000.0);
                }
                last_spawn = now;
                spawns += 1;
            }
            now += 33.0;
        }
        assert!(gaps.iter().all(|g| *g >= 19.9 && *g <= 90.5), "gaps out of range: {gaps:?}");
        let distinct: std::collections::HashSet<i64> = gaps.iter().map(|g| (*g * 10.0) as i64).collect();
        assert!(distinct.len() > 20, "intervals should be randomized, not fixed");
    }

    #[test]
    fn weighted_selection_follows_weights() {
        let mut rng = StdRng::seed_from_u64(99);
        let mut counts: HashMap<String, u32> = HashMap::new();
        for _ in 0..20_000 {
            *counts.entry(weighted_pick(&cands(), &mut rng).unwrap()).or_default() += 1;
        }
        let share = |id: &str| counts[id] as f32 / 20_000.0;
        assert!((share("spider") - 30.0 / 95.0).abs() < 0.02);
        assert!((share("cockroach") - 25.0 / 95.0).abs() < 0.02);
        assert!(share("clown") < share("ghost"));
    }

    #[test]
    fn only_listed_candidates_are_selected() {
        let mut rng = StdRng::seed_from_u64(5);
        let only = vec![("ghost".to_string(), 1)];
        for _ in 0..100 {
            assert_eq!(weighted_pick(&only, &mut rng).unwrap(), "ghost");
        }
        assert!(weighted_pick(&[], &mut rng).is_none());
        assert!(weighted_pick(&[("x".into(), 0)], &mut rng).is_none());
    }

    #[test]
    fn never_spawns_at_the_cap() {
        let cfg = SpawnConfig::from_settings(&Settings::default());
        let mut rng = StdRng::seed_from_u64(2);
        let mut s = SpawnScheduler::new();
        let mut now = 0.0;
        while now < 600_000.0 {
            assert!(s.update(now, &cfg, cfg.cap, &cands(), &mut rng).is_none());
            now += 100.0;
        }
        // Space frees up: a spawn follows shortly.
        let mut spawned = false;
        for _ in 0..200 {
            now += 100.0;
            if s.update(now, &cfg, cfg.cap - 1, &cands(), &mut rng).is_some() {
                spawned = true;
                break;
            }
        }
        assert!(spawned);
    }

    #[test]
    fn reset_stops_pending_spawn_and_reschedules() {
        let cfg = SpawnConfig::from_settings(&Settings::default());
        let mut rng = StdRng::seed_from_u64(3);
        let mut s = SpawnScheduler::new();
        s.update(0.0, &cfg, 0, &cands(), &mut rng);
        assert!(s.next_in_ms(0.0).is_some());
        s.reset();
        assert!(s.next_in_ms(0.0).is_none());
    }

    #[test]
    fn soon_brings_the_next_spawn_within_seconds() {
        let cfg = SpawnConfig::from_settings(&Settings::default());
        let mut rng = StdRng::seed_from_u64(4);
        let mut s = SpawnScheduler::new();
        // Use up the quick first spawn so the scheduler is on its slow 20-90 s cadence.
        let mut now = 0.0;
        while s.update(now, &cfg, 0, &cands(), &mut rng).is_none() {
            now += 100.0;
        }
        s.soon();
        let start = now;
        loop {
            now += 100.0;
            if s.update(now, &cfg, 0, &cands(), &mut rng).is_some() {
                break;
            }
            assert!(now - start < 12_500.0, "Start should bring a creature within about 12 seconds");
        }
    }

    #[test]
    fn intensity_changes_frequency_and_cap() {
        let mut low = Settings::default();
        low.intensity = Intensity::Low;
        let mut high = Settings::default();
        high.intensity = Intensity::High;
        let (l, h) = (SpawnConfig::from_settings(&low), SpawnConfig::from_settings(&high));
        assert!(h.max_sec < l.max_sec && h.min_sec < l.min_sec);
        assert!(h.cap > l.cap && h.cap <= 8);
    }
}
