//! Horror/ambient effect catalogue and its independent scheduler.
//!
//! Rust decides *when* an effect happens and gives it a seed; the overlay renders it
//! deterministically from (kind, seed, progress). Photosensitivity rule: every effect's
//! `max_flash_rate` must be <= 3 flashes/second, with no area exemption.

use super::entity::*;
use rand::rngs::StdRng;
use rand::Rng;
use std::collections::HashMap;

pub const MAX_FLASH_RATE_HZ: f32 = 3.0;

#[allow(clippy::too_many_arguments)]
fn fx(id: &str, name: &str, group: &str, weight: u32, cooldown: f32, duration_ms: u32, flash_rate: f32, flash_area: f32, heavy: bool) -> EffectDefinition {
    EffectDefinition {
        id: id.into(),
        name: name.into(),
        group: group.into(),
        weight,
        cooldown_sec: cooldown,
        duration_ms,
        max_flash_rate: flash_rate,
        flash_area,
        motion_heavy: heavy,
    }
}

pub fn builtin_effects() -> Vec<EffectDefinition> {
    vec![
        // Blood
        fx("blood_drops", "Falling blood droplets", "blood", 30, 45.0, 9000, 0.0, 0.0, false),
        fx("blood_splash", "Blood splash", "blood", 18, 60.0, 4500, 0.0, 0.0, false),
        fx("handprints", "Bloody handprints", "blood", 16, 90.0, 9000, 0.0, 0.0, false),
        fx("blood_drip_edges", "Blood dripping down the edges", "blood", 22, 75.0, 12000, 0.0, 0.0, false),
        // Jump scares
        fx("spider_drop", "Spider drops into view", "jumpscare", 8, 120.0, 2600, 0.0, 0.0, false),
        fx("ghost_rush", "Ghost rushes the screen", "jumpscare", 6, 150.0, 1800, 1.0, 0.3, true),
        fx("face", "A face briefly appears", "jumpscare", 5, 180.0, 1300, 1.0, 0.25, false),
        fx("hand_reach", "A hand reaches into view", "jumpscare", 6, 150.0, 3200, 0.0, 0.0, false),
        fx("creature_lunge", "A creature lunges at you", "jumpscare", 5, 180.0, 1500, 1.0, 0.4, true),
        // Environmental
        fx("screen_shake", "Screen shake", "environmental", 10, 90.0, 1400, 0.0, 0.0, true),
        fx("fog", "Creeping fog", "environmental", 25, 120.0, 16000, 0.0, 0.0, false),
        fx("particles", "Floating particles", "environmental", 25, 60.0, 14000, 0.0, 0.0, false),
        fx("bats", "Bats crossing the screen", "environmental", 14, 90.0, 6000, 0.0, 0.0, false),
        fx("shadows", "Brief shadows", "environmental", 14, 90.0, 4200, 0.0, 0.0, false),
        fx("graveyard", "A graveyard rises", "environmental", 12, 150.0, 11000, 0.0, 0.0, false),
        // Messages: threatening words scrawled on the screen. Pure fade, no flashing.
        fx("writing", "Threatening message", "message", 14, 100.0, 6500, 0.0, 0.0, false),
    ]
}

pub fn validate_effects(defs: &[EffectDefinition]) -> Result<(), String> {
    for d in defs {
        if d.max_flash_rate > MAX_FLASH_RATE_HZ {
            return Err(format!("effect {} declares {} flashes/sec (max {})", d.id, d.max_flash_rate, MAX_FLASH_RATE_HZ));
        }
        if d.duration_ms == 0 {
            return Err(format!("effect {} has zero duration", d.id));
        }
    }
    Ok(())
}

struct Live {
    effect: ActiveEffect,
    started_ms: f64,
}

pub struct EffectScheduler {
    defs: Vec<EffectDefinition>,
    live: Vec<Live>,
    last_fired: HashMap<String, f64>,
    next_check_ms: Option<f64>,
}

pub struct EffectConfig<'a> {
    pub cooldown_sec: f32,
    pub intensity: Intensity,
    pub reduced_motion: bool,
    pub enabled: &'a HashMap<String, bool>,
    pub display_ids: &'a [i32],
    pub max_concurrent: usize,
}

impl EffectScheduler {
    pub fn new() -> Self {
        Self { defs: builtin_effects(), live: Vec::new(), last_fired: HashMap::new(), next_check_ms: None }
    }

    pub fn definitions(&self) -> &[EffectDefinition] {
        &self.defs
    }

    fn intensity_factor(i: Intensity) -> f32 {
        match i {
            Intensity::Low => 1.0,
            Intensity::Medium => 0.55,
            Intensity::High => 0.3,
        }
    }

    pub fn reset_schedule(&mut self) {
        self.next_check_ms = None;
    }

    pub fn clear(&mut self) {
        self.live.clear();
    }

    pub fn active_count(&self) -> usize {
        self.live.len()
    }

    fn is_allowed(&self, def: &EffectDefinition, cfg: &EffectConfig, now_ms: f64, ignore_cooldown: bool) -> bool {
        if !cfg.enabled.get(&def.id).copied().unwrap_or(true) {
            return false;
        }
        if cfg.reduced_motion && def.motion_heavy {
            return false;
        }
        if self.live.iter().any(|l| l.effect.kind == def.id) {
            return false;
        }
        if ignore_cooldown {
            return true;
        }
        match self.last_fired.get(&def.id) {
            Some(t) => now_ms - t >= def.cooldown_sec as f64 * 1000.0,
            None => true,
        }
    }

    fn start(&mut self, def: &EffectDefinition, cfg: &EffectConfig, now_ms: f64, rng: &mut StdRng) -> Option<ActiveEffect> {
        if cfg.display_ids.is_empty() {
            return None;
        }
        let display_id = cfg.display_ids[rng.gen_range(0..cfg.display_ids.len())];
        let effect = ActiveEffect {
            id: uuid::Uuid::new_v4().to_string(),
            kind: def.id.clone(),
            display_id,
            age_ms: 0,
            duration_ms: def.duration_ms,
            seed: rng.gen(),
            fx: rng.gen_range(0.08..0.92),
            fy: rng.gen_range(0.15..0.85),
        };
        self.last_fired.insert(def.id.clone(), now_ms);
        self.live.push(Live { effect: effect.clone(), started_ms: now_ms });
        Some(effect)
    }

    /// Advance the scheduler. Returns effects started on this tick.
    pub fn update(&mut self, now_ms: f64, cfg: &EffectConfig, rng: &mut StdRng) -> Vec<ActiveEffect> {
        self.live.retain(|l| now_ms - l.started_ms < l.effect.duration_ms as f64);
        for l in &mut self.live {
            l.effect.age_ms = (now_ms - l.started_ms).max(0.0) as u32;
        }

        let factor = Self::intensity_factor(cfg.intensity);
        let next = match self.next_check_ms {
            Some(n) => n,
            None => {
                let base = cfg.cooldown_sec.max(1.0) as f64 * 1000.0;
                let wait = rng.gen_range(base..base * 2.5) * factor as f64;
                self.next_check_ms = Some(now_ms + wait);
                return Vec::new();
            }
        };
        if now_ms < next {
            return Vec::new();
        }
        self.next_check_ms = None;
        if self.live.len() >= cfg.max_concurrent {
            return Vec::new();
        }

        let candidates: Vec<EffectDefinition> =
            self.defs.iter().filter(|d| self.is_allowed(d, cfg, now_ms, false)).cloned().collect();
        let total: u32 = candidates.iter().map(|d| d.weight).sum();
        if total == 0 {
            return Vec::new();
        }
        let mut roll = rng.gen_range(0..total);
        for d in &candidates {
            if roll < d.weight {
                return self.start(d, cfg, now_ms, rng).into_iter().collect();
            }
            roll -= d.weight;
        }
        Vec::new()
    }

    /// Manual scare (tray / UI). Picks a jump scare (or the named effect), ignoring cooldown.
    pub fn trigger_scare(&mut self, kind: Option<&str>, now_ms: f64, cfg: &EffectConfig, rng: &mut StdRng) -> Option<ActiveEffect> {
        let pool: Vec<EffectDefinition> = self
            .defs
            .iter()
            .filter(|d| match kind {
                Some(k) => d.id == k,
                None => d.group == "jumpscare",
            })
            .filter(|d| cfg.enabled.get(&d.id).copied().unwrap_or(true))
            .filter(|d| !(cfg.reduced_motion && d.motion_heavy))
            .filter(|d| !self.live.iter().any(|l| l.effect.kind == d.id))
            .cloned()
            .collect();
        if pool.is_empty() {
            return None;
        }
        let d = pool[rng.gen_range(0..pool.len())].clone();
        self.start(&d, cfg, now_ms, rng)
    }

    pub fn snapshot(&self) -> Vec<ActiveEffect> {
        self.live.iter().map(|l| l.effect.clone()).collect()
    }
}

impl Default for EffectScheduler {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::SeedableRng;

    fn cfg<'a>(enabled: &'a HashMap<String, bool>, ids: &'a [i32], reduced: bool) -> EffectConfig<'a> {
        EffectConfig { cooldown_sec: 60.0, intensity: Intensity::High, reduced_motion: reduced, enabled, display_ids: ids, max_concurrent: 3 }
    }

    #[test]
    fn every_effect_respects_flash_cap() {
        validate_effects(&builtin_effects()).unwrap();
        for d in builtin_effects() {
            assert!(d.max_flash_rate <= MAX_FLASH_RATE_HZ, "{}", d.id);
        }
    }

    #[test]
    fn validation_rejects_strobe() {
        let mut defs = builtin_effects();
        defs[0].max_flash_rate = 10.0;
        assert!(validate_effects(&defs).is_err());
    }

    #[test]
    fn effects_fire_independently_and_expire() {
        let mut s = EffectScheduler::new();
        let mut rng = StdRng::seed_from_u64(7);
        let enabled = HashMap::new();
        let ids = [0];
        let c = cfg(&enabled, &ids, false);
        let mut fired = 0;
        let mut now = 0.0;
        while now < 30.0 * 60.0 * 1000.0 {
            fired += s.update(now, &c, &mut rng).len();
            now += 33.0;
        }
        assert!(fired > 5, "expected several random effects, got {fired}");
        s.update(now + 60_000.0, &c, &mut rng);
        assert!(s.active_count() <= 1);
    }

    #[test]
    fn disabled_effects_never_fire() {
        let mut s = EffectScheduler::new();
        let mut rng = StdRng::seed_from_u64(1);
        let mut enabled = HashMap::new();
        for d in builtin_effects() {
            enabled.insert(d.id, false);
        }
        let ids = [0];
        let c = cfg(&enabled, &ids, false);
        let mut now = 0.0;
        let mut fired = 0;
        while now < 20.0 * 60.0 * 1000.0 {
            fired += s.update(now, &c, &mut rng).len();
            now += 50.0;
        }
        assert_eq!(fired, 0);
        assert!(s.trigger_scare(None, now, &c, &mut rng).is_none());
    }

    #[test]
    fn reduced_motion_suppresses_heavy_effects() {
        let mut s = EffectScheduler::new();
        let mut rng = StdRng::seed_from_u64(3);
        let enabled = HashMap::new();
        let ids = [0];
        let c = cfg(&enabled, &ids, true);
        for _ in 0..200 {
            if let Some(e) = s.trigger_scare(None, 0.0, &c, &mut rng) {
                let def = builtin_effects().into_iter().find(|d| d.id == e.kind).unwrap();
                assert!(!def.motion_heavy);
                s.clear();
            }
        }
    }

    #[test]
    fn manual_scare_ignores_cooldown_but_not_duplicates() {
        let mut s = EffectScheduler::new();
        let mut rng = StdRng::seed_from_u64(5);
        let enabled = HashMap::new();
        let ids = [0];
        let c = cfg(&enabled, &ids, false);
        let first = s.trigger_scare(Some("face"), 0.0, &c, &mut rng);
        assert!(first.is_some());
        assert!(s.trigger_scare(Some("face"), 10.0, &c, &mut rng).is_none());
    }
}
