//! Weapon registry and cooldown tracking.

use super::entity::*;
use std::collections::HashMap;

#[allow(clippy::too_many_arguments)]
fn w(id: &str, name: &str, icon: &str, anim: &str, cooldown_ms: u64, damage: i32, sound: &str, targets: Vec<CreatureCategory>, unlock_kills: u32, desc: &str) -> WeaponDef {
    WeaponDef {
        id: id.into(),
        name: name.into(),
        icon: icon.into(),
        animation: anim.into(),
        cooldown_ms,
        target_categories: targets,
        damage,
        sound: sound.into(),
        description: desc.into(),
        unlock_kills,
    }
}

pub fn builtin_weapons() -> Vec<WeaponDef> {
    vec![
        w("pistol", "Pistol", "crosshair", "bullet", 350, 1, "shot", vec![], 0, "A bullet travels from your cursor to the target."),
        w("shoe", "Shoe", "footprints", "shoe", 900, 2, "thud", vec![], 3, "A giant shoe stomps the target flat."),
        w("holywater", "Holy Water", "droplets", "holy", 800, 5, "holy", vec![CreatureCategory::Ghost], 8, "Dissolves ghosts. Has no effect on anything else."),
        w("electric", "Electric Gun", "zap", "lightning", 700, 2, "zap", vec![], 15, "An electrical discharge arcs onto the target."),
        w("flamethrower", "Flamethrower", "flame", "fire", 1100, 3, "fire", vec![], 30, "A burst of fire engulfs the target."),
    ]
}

pub fn find_weapon(id: &str) -> Option<WeaponDef> {
    builtin_weapons().into_iter().find(|w| w.id == id)
}

impl WeaponDef {
    pub fn can_target(&self, category: CreatureCategory) -> bool {
        self.target_categories.is_empty() || self.target_categories.contains(&category)
    }
}

/// Per-weapon cooldown tracking against a monotonically increasing clock (ms).
#[derive(Default)]
pub struct Cooldowns {
    last_fired: HashMap<String, f64>,
}

impl Cooldowns {
    pub fn ready(&self, weapon: &WeaponDef, now_ms: f64) -> bool {
        match self.last_fired.get(&weapon.id) {
            Some(t) => now_ms - t >= weapon.cooldown_ms as f64,
            None => true,
        }
    }

    pub fn mark(&mut self, weapon: &WeaponDef, now_ms: f64) {
        self.last_fired.insert(weapon.id.clone(), now_ms);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_has_spec_weapons() {
        let ids: Vec<_> = builtin_weapons().into_iter().map(|w| w.id).collect();
        for id in ["pistol", "shoe", "electric", "flamethrower", "holywater"] {
            assert!(ids.contains(&id.to_string()), "missing {id}");
        }
        assert_eq!(find_weapon("pistol").unwrap().unlock_kills, 0, "the starting weapon is never locked");
    }

    #[test]
    fn holy_water_only_targets_ghosts() {
        let hw = find_weapon("holywater").unwrap();
        assert!(hw.can_target(CreatureCategory::Ghost));
        assert!(!hw.can_target(CreatureCategory::Spider));
        assert!(find_weapon("pistol").unwrap().can_target(CreatureCategory::Spider));
    }

    #[test]
    fn cooldown_enforced() {
        let p = find_weapon("pistol").unwrap();
        let mut cd = Cooldowns::default();
        assert!(cd.ready(&p, 0.0));
        cd.mark(&p, 1000.0);
        assert!(!cd.ready(&p, 1100.0));
        assert!(cd.ready(&p, 1000.0 + p.cooldown_ms as f64));
    }
}
