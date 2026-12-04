//! Authoritative game engine. Owns every creature instance.
//!
//! Time is a simulated clock (`time_ms`) advanced by `update_creatures`, which keeps the
//! engine deterministic and unit-testable. A single loop in `runtime.rs` drives it.

use super::entity::*;
use super::movement::{create_behavior, Behavior, Bounds, Motion, Platform};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use std::collections::HashMap;

/// A display in logical (CSS) pixels.
#[derive(Debug, Clone, Copy)]
pub struct Display {
    pub id: i32,
    pub w: f32,
    pub h: f32,
}

const SPAWN_FADE_MS: f64 = 350.0;
/// How long a dying creature stays on screen (death animation + short hold).
pub const DEATH_TOTAL_MS: f64 = 1300.0;

struct Creature {
    id: String,
    def_id: String,
    display_id: i32,
    health: i32,
    motion: Motion,
    behavior: Box<dyn Behavior>,
    spawned_at: f64,
    state: CreatureState,
    state_since: f64,
    animation: String,
    killed: bool,
}

#[derive(Debug, Clone)]
pub enum EngineEvent {
    /// A creature spawned (for encounter statistics).
    Spawned { definition_id: String, name: String },
    /// A clown performed its jump scare.
    ClownScare { display_id: i32 },
}

#[derive(Debug, Clone)]
pub struct ShotResult {
    pub outcome: ShotOutcome,
    pub creature_id: Option<String>,
    pub definition_id: Option<String>,
    pub creature_name: Option<String>,
    pub category: Option<CreatureCategory>,
    /// Creature centre in display-local logical pixels (bullet target).
    pub target: Option<(f32, f32)>,
}

pub struct Engine {
    pub time_ms: f64,
    pub rng: StdRng,
    tick: u64,
    creatures: Vec<Creature>,
    defs: HashMap<String, CreatureDefinition>,
    displays: Vec<Display>,
    platforms: HashMap<i32, Vec<Platform>>,
}

impl Engine {
    pub fn new(seed: u64) -> Self {
        Self {
            time_ms: 0.0,
            rng: StdRng::seed_from_u64(seed),
            tick: 0,
            creatures: Vec::new(),
            defs: HashMap::new(),
            displays: Vec::new(),
            platforms: HashMap::new(),
        }
    }

    pub fn set_definitions(&mut self, defs: Vec<CreatureDefinition>) {
        self.defs = defs.into_iter().map(|d| (d.id.clone(), d)).collect();
        // A deleted (custom) creature disappears immediately.
        let defs = &self.defs;
        self.creatures.retain(|c| defs.contains_key(&c.def_id));
    }

    pub fn set_displays(&mut self, displays: Vec<Display>) {
        self.displays = displays;
        let ids: Vec<i32> = self.displays.iter().map(|d| d.id).collect();
        self.creatures.retain(|c| ids.contains(&c.display_id));
    }

    pub fn display_ids(&self) -> Vec<i32> {
        self.displays.iter().map(|d| d.id).collect()
    }

    pub fn set_platforms(&mut self, platforms: HashMap<i32, Vec<Platform>>) {
        self.platforms = platforms;
    }

    pub fn definition(&self, id: &str) -> Option<&CreatureDefinition> {
        self.defs.get(id)
    }

    /// Number of living (not dying) creatures.
    pub fn active_count(&self) -> usize {
        self.creatures.iter().filter(|c| !c.killed).count()
    }

    pub fn total_count(&self) -> usize {
        self.creatures.len()
    }

    pub fn clear(&mut self) {
        self.creatures.clear();
    }

    /// Spawn a creature of `def_id` on `display_id` (random display when `None`).
    pub fn spawn_creature(&mut self, def_id: &str, display_id: Option<i32>) -> Option<(String, EngineEvent)> {
        let def = self.defs.get(def_id)?.clone();
        if self.displays.is_empty() {
            return None;
        }
        let display = match display_id.and_then(|id| self.displays.iter().find(|d| d.id == id)) {
            Some(d) => *d,
            None => self.displays[self.rng.gen_range(0..self.displays.len())],
        };
        let bounds = Bounds { w: display.w, h: display.h };
        let half = (def.hitbox.width * 0.5, def.hitbox.height * 0.5);
        let plats = self.platforms.get(&display.id).cloned().unwrap_or_default();
        let (behavior, motion) = create_behavior(def.movement_type, bounds, half, def.movement_speed, &plats, &mut self.rng);
        let id = uuid::Uuid::new_v4().to_string();
        let animation = def.animation_for(CreatureState::Spawning);
        self.creatures.push(Creature {
            id: id.clone(),
            def_id: def.id.clone(),
            display_id: display.id,
            health: def.health,
            motion,
            behavior,
            spawned_at: self.time_ms,
            state: CreatureState::Spawning,
            state_since: self.time_ms,
            animation,
            killed: false,
        });
        Some((id, EngineEvent::Spawned { definition_id: def.id, name: def.name }))
    }

    /// Advance the world: movement, animation state, and removal of finished creatures.
    pub fn update_creatures(&mut self, dt_ms: f64) -> Vec<EngineEvent> {
        self.time_ms += dt_ms;
        self.tick += 1;
        let mut events = Vec::new();
        self.update_movement((dt_ms / 1000.0) as f32, &mut events);
        self.update_animation_state();
        self.remove_dead_creatures();
        events
    }

    fn update_movement(&mut self, dt: f32, events: &mut Vec<EngineEvent>) {
        let displays: HashMap<i32, Display> = self.displays.iter().map(|d| (d.id, *d)).collect();
        let Engine { creatures, rng, platforms, .. } = self;
        for c in creatures.iter_mut().filter(|c| !c.killed) {
            let Some(display) = displays.get(&c.display_id) else { continue };
            let plats = platforms.get(&c.display_id).map(|p| p.as_slice()).unwrap_or(&[]);
            c.behavior.update(&mut c.motion, dt, Bounds { w: display.w, h: display.h }, plats, rng);
            if c.motion.scare {
                events.push(EngineEvent::ClownScare { display_id: c.display_id });
            }
        }
    }

    fn update_animation_state(&mut self) {
        let now = self.time_ms;
        let defs = &self.defs;
        for c in self.creatures.iter_mut() {
            if c.killed {
                continue;
            }
            let Some(def) = defs.get(&c.def_id) else { continue };
            let want = if now - c.spawned_at < SPAWN_FADE_MS { CreatureState::Spawning } else { c.motion.state };
            if want != c.state {
                c.state = want;
                c.state_since = now;
                c.animation = def.animation_for(want);
            }
        }
    }

    fn death_total_ms(&self, c: &Creature) -> f64 {
        self.defs.get(&c.def_id).map(|d| d.death_duration_ms()).unwrap_or(DEATH_TOTAL_MS)
    }

    fn remove_dead_creatures(&mut self) {
        let now = self.time_ms;
        let defs = &self.defs;
        self.creatures.retain(|c| {
            if c.killed {
                let total = defs.get(&c.def_id).map(|d| d.death_duration_ms()).unwrap_or(DEATH_TOTAL_MS);
                now - c.state_since < total
            } else {
                !c.motion.done
            }
        });
    }

    fn hitbox_of(&self, c: &Creature) -> Hitbox {
        let (w, h) = self
            .defs
            .get(&c.def_id)
            .map(|d| (d.hitbox.width, d.hitbox.height))
            .unwrap_or((c.motion.half_w * 2.0, c.motion.half_h * 2.0));
        Hitbox { x: c.motion.x - w / 2.0, y: c.motion.y - h / 2.0, width: w, height: h }
    }

    /// Index of the topmost living creature whose hitbox contains the point.
    pub fn check_collision(&self, display_id: i32, x: f32, y: f32) -> Option<usize> {
        self.creatures
            .iter()
            .enumerate()
            .rev()
            .find(|(_, c)| c.display_id == display_id && !c.killed && self.hitbox_of(c).contains(x, y))
            .map(|(i, _)| i)
    }

    pub fn kill_creature(&mut self, idx: usize) {
        let now = self.time_ms;
        let death = self.defs.get(&self.creatures[idx].def_id).map(|d| d.death_animation.clone()).unwrap_or_else(|| "death".into());
        let c = &mut self.creatures[idx];
        c.killed = true;
        c.health = 0;
        c.state = CreatureState::Dying;
        c.state_since = now;
        c.animation = death;
        c.motion.vx = 0.0;
        c.motion.vy = 0.0;
        c.motion.tethered = false;
        c.motion.alpha = c.motion.alpha.max(0.6);
    }

    /// Nearest living creature on `display_id` to the point that `weapon` can kill.
    pub fn nearest_targetable(&self, display_id: i32, x: f32, y: f32, weapon: &WeaponDef) -> Option<usize> {
        self.creatures
            .iter()
            .enumerate()
            .filter(|(_, c)| c.display_id == display_id && !c.killed)
            .filter(|(_, c)| self.defs.get(&c.def_id).map(|d| weapon.can_target(d.category)).unwrap_or(false))
            .min_by(|(_, a), (_, b)| {
                let da = (a.motion.x - x).powi(2) + (a.motion.y - y).powi(2);
                let db = (b.motion.x - x).powi(2) + (b.motion.y - y).powi(2);
                da.total_cmp(&db)
            })
            .map(|(i, _)| i)
    }

    /// Apply `weapon` to the creature at `idx`, returning the outcome.
    fn resolve_hit(&mut self, idx: usize, weapon: &WeaponDef) -> ShotResult {
        let miss = ShotResult { outcome: ShotOutcome::Miss, creature_id: None, definition_id: None, creature_name: None, category: None, target: None };
        let c = &self.creatures[idx];
        let Some(def) = self.defs.get(&c.def_id).cloned() else { return miss };
        let base = ShotResult {
            outcome: ShotOutcome::Fizzle,
            creature_id: Some(c.id.clone()),
            definition_id: Some(def.id.clone()),
            creature_name: Some(def.name.clone()),
            category: Some(def.category),
            target: Some((c.motion.x, c.motion.y)),
        };
        if !weapon.can_target(def.category) {
            return base;
        }
        self.creatures[idx].health -= weapon.damage;
        if self.creatures[idx].health <= 0 {
            self.kill_creature(idx);
            ShotResult { outcome: ShotOutcome::Kill, ..base }
        } else {
            ShotResult { outcome: ShotOutcome::Hit, ..base }
        }
    }

    fn no_target() -> ShotResult {
        ShotResult { outcome: ShotOutcome::Miss, creature_id: None, definition_id: None, creature_name: None, category: None, target: None }
    }

    /// Precise shot: the cursor must be on a creature's hitbox.
    pub fn shoot(&mut self, display_id: i32, x: f32, y: f32, weapon: &WeaponDef) -> ShotResult {
        match self.check_collision(display_id, x, y) {
            Some(idx) => self.resolve_hit(idx, weapon),
            None => Self::no_target(),
        }
    }

    /// Auto-aim shot: hit the nearest creature the weapon can kill on this display.
    pub fn shoot_auto(&mut self, display_id: i32, x: f32, y: f32, weapon: &WeaponDef) -> ShotResult {
        match self.nearest_targetable(display_id, x, y, weapon) {
            Some(idx) => self.resolve_hit(idx, weapon),
            None => Self::no_target(),
        }
    }

    pub fn get_game_snapshot(&self) -> Vec<CreatureInstance> {
        let now = self.time_ms;
        self.creatures
            .iter()
            .map(|c| {
                let def = self.defs.get(&c.def_id);
                let rotates = def.map(|d| matches!(d.movement_type, MovementType::Spider | MovementType::Cockroach)).unwrap_or(false);
                let age = now - c.spawned_at;
                let mut fade = (age / SPAWN_FADE_MS).clamp(0.0, 1.0) as f32;
                if c.killed {
                    // Fade the body out over the last 400 ms of the death hold.
                    let total = self.death_total_ms(c);
                    let k = ((now - c.state_since - (total - 400.0)) / 400.0).clamp(0.0, 1.0) as f32;
                    fade *= 1.0 - k;
                }
                CreatureInstance {
                    id: c.id.clone(),
                    definition_id: c.def_id.clone(),
                    display_id: c.display_id,
                    x: c.motion.x,
                    y: c.motion.y,
                    velocity_x: c.motion.vx,
                    velocity_y: c.motion.vy,
                    angle: if rotates { c.motion.angle } else { 0.0 },
                    alpha: c.motion.alpha * fade,
                    flip: !rotates && c.motion.vx < 0.0,
                    health: c.health,
                    state: c.state,
                    current_animation: c.animation.clone(),
                    state_age_ms: (now - c.state_since).max(0.0) as u32,
                    spawn_age_ms: age.max(0.0) as u32,
                    hitbox: self.hitbox_of(c),
                    tethered: c.motion.tethered,
                    tether_y: c.motion.tether_y,
                }
            })
            .collect()
    }

    pub fn tick(&self) -> u64 {
        self.tick
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::definitions::builtin_definitions;
    use crate::game::weapons::find_weapon;

    fn engine() -> Engine {
        let mut e = Engine::new(42);
        e.set_definitions(builtin_definitions());
        e.set_displays(vec![Display { id: 0, w: 1920.0, h: 1080.0 }, Display { id: 1, w: 1280.0, h: 720.0 }]);
        e
    }

    /// Put a creature at a known spot by running a clown (stationary while idle).
    fn parked(e: &mut Engine, def: &str, display: i32, x: f32, y: f32) -> String {
        let (id, _) = e.spawn_creature(def, Some(display)).unwrap();
        let c = e.creatures.iter_mut().find(|c| c.id == id).unwrap();
        c.motion.x = x;
        c.motion.y = y;
        c.motion.vx = 0.0;
        c.motion.vy = 0.0;
        // Freeze behaviour so the test controls position.
        c.behavior = Box::new(Frozen);
        id
    }

    struct Frozen;
    impl Behavior for Frozen {
        fn update(&mut self, m: &mut Motion, _dt: f32, _b: Bounds, _p: &[Platform], _r: &mut StdRng) {
            m.state = CreatureState::Idle;
        }
    }

    #[test]
    fn spawns_multiple_creatures_of_different_types() {
        let mut e = engine();
        for d in ["spider", "cockroach", "ghost"] {
            assert!(e.spawn_creature(d, None).is_some());
        }
        assert_eq!(e.active_count(), 3);
        let snap = e.get_game_snapshot();
        assert_eq!(snap.len(), 3);
        assert!(e.spawn_creature("does-not-exist", None).is_none());
    }

    #[test]
    fn newly_spawned_creature_goes_through_spawning_state() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 500.0, 500.0);
        e.update_creatures(33.0);
        assert_eq!(e.get_game_snapshot()[0].state, CreatureState::Spawning);
        for _ in 0..20 {
            e.update_creatures(33.0);
        }
        let s = &e.get_game_snapshot()[0];
        assert_eq!(s.state, CreatureState::Idle);
        assert_eq!(s.current_animation, "idle");
    }

    #[test]
    fn collision_selects_the_right_creature_and_display() {
        let mut e = engine();
        let a = parked(&mut e, "spider", 0, 300.0, 300.0);
        let b = parked(&mut e, "ghost", 0, 900.0, 600.0);
        let on_other_display = parked(&mut e, "cockroach", 1, 300.0, 300.0);
        let hit_a = e.check_collision(0, 300.0, 300.0).unwrap();
        assert_eq!(e.creatures[hit_a].id, a);
        let hit_b = e.check_collision(0, 910.0, 620.0).unwrap();
        assert_eq!(e.creatures[hit_b].id, b);
        let hit_c = e.check_collision(1, 300.0, 300.0).unwrap();
        assert_eq!(e.creatures[hit_c].id, on_other_display);
        assert!(e.check_collision(0, 1500.0, 100.0).is_none());
        // Just outside the spider's 84x84 hitbox.
        assert!(e.check_collision(0, 300.0 + 43.0, 300.0).is_none());
    }

    #[test]
    fn miss_never_kills_and_incompatible_weapon_fizzles() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 300.0, 300.0);
        let pistol = find_weapon("pistol").unwrap();
        let holy = find_weapon("holywater").unwrap();
        assert_eq!(e.shoot(0, 1000.0, 1000.0, &pistol).outcome, ShotOutcome::Miss);
        assert_eq!(e.shoot(0, 300.0, 300.0, &holy).outcome, ShotOutcome::Fizzle);
        assert_eq!(e.active_count(), 1);
        assert_eq!(e.shoot(0, 300.0, 300.0, &pistol).outcome, ShotOutcome::Kill);
        assert_eq!(e.active_count(), 0);
    }

    #[test]
    fn auto_aim_hits_the_nearest_creature_without_precise_aiming() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 200.0, 200.0);
        let far = parked(&mut e, "cockroach", 0, 1600.0, 900.0);
        let pistol = find_weapon("pistol").unwrap();
        // Cursor nowhere near either creature; auto-aim still fires at the closer one.
        let r = e.shoot_auto(0, 300.0, 260.0, &pistol);
        assert_eq!(r.outcome, ShotOutcome::Kill);
        assert_eq!(r.definition_id.as_deref(), Some("spider"));
        // The far creature is untouched and is picked only when the cursor is nearer to it.
        assert!(e.get_game_snapshot().iter().any(|c| c.id == far));
        assert_eq!(e.shoot_auto(0, 1500.0, 850.0, &pistol).definition_id.as_deref(), Some("cockroach"));
    }

    #[test]
    fn auto_aim_respects_weapon_compatibility_and_display() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 500.0, 500.0); // closest, but holy water can't touch it
        parked(&mut e, "ghost", 0, 1200.0, 700.0);
        parked(&mut e, "ghost", 1, 100.0, 100.0); // other display, must be ignored
        let holy = find_weapon("holywater").unwrap();
        let r = e.shoot_auto(0, 500.0, 500.0, &holy);
        assert_eq!(r.outcome, ShotOutcome::Kill);
        assert_eq!(r.definition_id.as_deref(), Some("ghost"), "holy water skips the nearer spider for the ghost");
        // No compatible target on this display's cursor with a ghost-only weapon and no ghosts.
        let mut e2 = engine();
        e2.spawn_creature("spider", Some(0));
        assert_eq!(e2.shoot_auto(0, 0.0, 0.0, &holy).outcome, ShotOutcome::Miss);
    }

    #[test]
    fn multi_hit_creature_takes_several_shots() {
        let mut e = engine();
        parked(&mut e, "frankenstein", 0, 600.0, 600.0); // 3 health
        let pistol = find_weapon("pistol").unwrap();
        assert_eq!(e.shoot(0, 600.0, 600.0, &pistol).outcome, ShotOutcome::Hit);
        assert_eq!(e.shoot(0, 600.0, 600.0, &pistol).outcome, ShotOutcome::Hit);
        assert_eq!(e.shoot(0, 600.0, 600.0, &pistol).outcome, ShotOutcome::Kill);
    }

    #[test]
    fn dying_creatures_are_untargetable_and_removed_after_death_animation() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 300.0, 300.0);
        let pistol = find_weapon("pistol").unwrap();
        assert_eq!(e.shoot(0, 300.0, 300.0, &pistol).outcome, ShotOutcome::Kill);
        // A second shot at the same spot must not register another kill.
        assert_eq!(e.shoot(0, 300.0, 300.0, &pistol).outcome, ShotOutcome::Miss);
        let snap = e.get_game_snapshot();
        assert_eq!(snap[0].state, CreatureState::Dying);
        assert_eq!(snap[0].current_animation, "death");
        e.update_creatures(500.0);
        assert_eq!(e.total_count(), 1, "still playing death animation");
        e.update_creatures(DEATH_TOTAL_MS);
        assert_eq!(e.total_count(), 0, "removed after death animation");
    }

    #[test]
    fn creatures_that_leave_the_screen_are_removed() {
        let mut e = engine();
        e.spawn_creature("ghost", Some(0)).unwrap();
        for _ in 0..(30 * 120) {
            e.update_creatures(1000.0 / 30.0);
            if e.total_count() == 0 {
                return;
            }
        }
        panic!("ghost never left the screen");
    }

    #[test]
    fn deleting_a_definition_removes_its_live_creatures() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 100.0, 100.0);
        parked(&mut e, "ghost", 0, 300.0, 300.0);
        e.set_definitions(builtin_definitions().into_iter().filter(|d| d.id != "spider").collect());
        assert_eq!(e.total_count(), 1);
    }

    #[test]
    fn dead_creatures_fade_out_before_removal() {
        let mut e = engine();
        parked(&mut e, "spider", 0, 300.0, 300.0);
        e.update_creatures(500.0);
        let pistol = find_weapon("pistol").unwrap();
        e.shoot(0, 300.0, 300.0, &pistol);
        e.update_creatures(100.0);
        assert!(e.get_game_snapshot()[0].alpha > 0.5);
        e.update_creatures(1150.0);
        assert!(e.get_game_snapshot()[0].alpha < 0.2, "fading during the last part of the death hold");
    }

    #[test]
    fn removing_a_display_drops_its_creatures() {
        let mut e = engine();
        parked(&mut e, "spider", 1, 100.0, 100.0);
        e.set_displays(vec![Display { id: 0, w: 1920.0, h: 1080.0 }]);
        assert_eq!(e.total_count(), 0);
    }
}
