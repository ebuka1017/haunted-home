//! Built-in creature definitions. Seeded into `creature_definitions` on first run.
//!
//! Every built-in sheet uses the same 16-frame layout (128x128 frames in one row):
//!   idle 0-3, move 4-9, death 10-15.

use super::entity::*;
use std::collections::HashMap;

fn anims(move_name: &str, move_fps: f32) -> HashMap<String, AnimationDef> {
    let mut m = HashMap::new();
    m.insert("idle".to_string(), AnimationDef { frames: vec![0, 1, 2, 3], fps: 6.0, loop_animation: true });
    m.insert(move_name.to_string(), AnimationDef { frames: vec![4, 5, 6, 7, 8, 9], fps: move_fps, loop_animation: true });
    m.insert("death".to_string(), AnimationDef { frames: vec![10, 11, 12, 13, 14, 15], fps: 12.0, loop_animation: false });
    m
}

#[allow(clippy::too_many_arguments)]
fn def(
    id: &str,
    name: &str,
    sheet: &str,
    category: CreatureCategory,
    movement: MovementType,
    move_anim: &str,
    move_fps: f32,
    weight: u32,
    health: i32,
    hitbox: (f32, f32),
    scale: f32,
    speed: f32,
    unlock_kills: u32,
) -> CreatureDefinition {
    CreatureDefinition {
        id: id.into(),
        name: name.into(),
        category,
        sprite: format!("{sheet}.png"),
        frame_width: 128,
        frame_height: 128,
        animations: anims(move_anim, move_fps),
        behaviour: movement.as_str().into(),
        enabled: true,
        is_custom: false,
        spawn_weight: weight,
        health,
        hitbox: HitboxSize { width: hitbox.0, height: hitbox.1 },
        display_scale: scale,
        movement_type: movement,
        movement_speed: speed,
        spawn_animation: "idle".into(),
        death_animation: "death".into(),
        asset_path: format!("builtin:{sheet}"),
        unlock_kills,
    }
}

pub fn builtin_definitions() -> Vec<CreatureDefinition> {
    use CreatureCategory as C;
    use MovementType as M;
    vec![
        def("spider", "Furry Spider", "spider", C::Spider, M::Spider, "crawl", 14.0, 30, 1, (84.0, 84.0), 1.0, 95.0, 0),
        def("cockroach", "Cockroach", "cockroach", C::Cockroach, M::Cockroach, "crawl", 18.0, 25, 1, (64.0, 50.0), 0.7, 330.0, 0),
        def("ghost", "Ghost", "ghost", C::Ghost, M::Ghost, "float", 8.0, 20, 2, (90.0, 120.0), 1.2, 60.0, 0),
        def("frankenstein", "Frankenstein", "frankenstein", C::Frankenstein, M::Frankenstein, "walk", 8.0, 10, 3, (96.0, 170.0), 1.5, 38.0, 0),
        def("rat", "Rat", "rat", C::Rat, M::Cockroach, "crawl", 16.0, 5, 1, (84.0, 58.0), 0.85, 240.0, 0),
        def("clown", "Creepy Clown", "clown", C::Clown, M::Clown, "walk", 8.0, 5, 2, (90.0, 150.0), 1.4, 0.0, 0),
        // Bonus creatures, unlocked by lifetime kills. Same artwork, tougher and bigger.
        def("giant-spider", "Giant Furry Spider", "spider", C::Spider, M::Spider, "crawl", 11.0, 8, 3, (150.0, 150.0), 1.8, 70.0, 25),
        def("banshee", "Banshee", "ghost", C::Ghost, M::Ghost, "float", 11.0, 6, 3, (110.0, 150.0), 1.5, 115.0, 40),
    ]
}

impl CreatureDefinition {
    /// Animation name to play for a given creature state, falling back to `idle`.
    pub fn animation_for(&self, state: CreatureState) -> String {
        let candidates: &[&str] = match state {
            CreatureState::Spawning => {
                if self.animations.contains_key(&self.spawn_animation) {
                    return self.spawn_animation.clone();
                }
                &["spawn", "idle"]
            }
            CreatureState::Idle => &["idle"],
            CreatureState::Walking => &["walk", "crawl", "idle"],
            CreatureState::Crawling => &["crawl", "walk", "idle"],
            CreatureState::Floating => &["float", "walk", "idle"],
            CreatureState::Attacking => &["attack", "walk", "idle"],
            CreatureState::Dying => return self.death_animation.clone(),
        };
        for c in candidates {
            if self.animations.contains_key(*c) {
                return (*c).to_string();
            }
        }
        let mut names: Vec<&String> = self.animations.keys().collect();
        names.sort();
        names.first().map(|s| (*s).clone()).unwrap_or_else(|| "idle".into())
    }

    /// How long a dying creature stays on screen: its death animation plus a short hold.
    pub fn death_duration_ms(&self) -> f64 {
        let play = self
            .animations
            .get(&self.death_animation)
            .map(|a| if a.fps > 0.0 { a.frames.len() as f64 / a.fps as f64 * 1000.0 } else { 0.0 })
            .unwrap_or(500.0);
        (play + 800.0).clamp(600.0, 5000.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_ids_unique_and_weights_match_spec() {
        let defs = builtin_definitions();
        let mut ids: Vec<_> = defs.iter().map(|d| d.id.clone()).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), defs.len());
        let w = |id: &str| defs.iter().find(|d| d.id == id).unwrap().spawn_weight;
        assert_eq!((w("spider"), w("cockroach"), w("ghost"), w("frankenstein"), w("rat"), w("clown")), (30, 25, 20, 10, 5, 5));
    }

    #[test]
    fn spec_creatures_are_available_from_the_start() {
        for d in builtin_definitions().iter().filter(|d| ["spider", "cockroach", "ghost", "frankenstein", "rat", "clown"].contains(&d.id.as_str())) {
            assert_eq!(d.unlock_kills, 0, "{} must not be locked", d.id);
        }
        assert!(builtin_definitions().iter().any(|d| d.unlock_kills > 0), "bonus creatures exist");
    }

    #[test]
    fn animation_fallback_and_spawn_animation() {
        let mut d = builtin_definitions().remove(0);
        assert_eq!(d.animation_for(CreatureState::Crawling), "crawl");
        assert_eq!(d.animation_for(CreatureState::Floating), "idle");
        assert_eq!(d.animation_for(CreatureState::Dying), "death");
        assert_eq!(d.animation_for(CreatureState::Spawning), "idle");
        d.animations.insert("emerge".into(), AnimationDef { frames: vec![0], fps: 4.0, loop_animation: false });
        d.spawn_animation = "emerge".into();
        assert_eq!(d.animation_for(CreatureState::Spawning), "emerge");
    }

    #[test]
    fn death_duration_follows_the_death_animation() {
        let mut d = builtin_definitions().remove(0);
        assert_eq!(d.death_duration_ms(), 1300.0);
        d.animations.get_mut("death").unwrap().fps = 3.0; // 6 frames at 3 fps = 2 s
        assert_eq!(d.death_duration_ms(), 2800.0);
    }
}
