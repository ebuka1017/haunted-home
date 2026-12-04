//! Shared domain types. These mirror `src/types/index.ts` (camelCase over IPC).
//!
//! The Rust runtime owns the authoritative game state; the frontend only renders
//! snapshots built from these types.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CreatureState {
    Spawning,
    Idle,
    Walking,
    Crawling,
    Floating,
    Attacking,
    Dying,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CreatureCategory {
    Spider,
    Cockroach,
    Ghost,
    Frankenstein,
    Rat,
    Clown,
    Zombie,
    Doll,
    Monster,
    Other,
}

impl CreatureCategory {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Spider => "spider",
            Self::Cockroach => "cockroach",
            Self::Ghost => "ghost",
            Self::Frankenstein => "frankenstein",
            Self::Rat => "rat",
            Self::Clown => "clown",
            Self::Zombie => "zombie",
            Self::Doll => "doll",
            Self::Monster => "monster",
            Self::Other => "other",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MovementType {
    Spider,
    Cockroach,
    Ghost,
    Frankenstein,
    Clown,
    Static,
}

impl MovementType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Spider => "spider",
            Self::Cockroach => "cockroach",
            Self::Ghost => "ghost",
            Self::Frankenstein => "frankenstein",
            Self::Clown => "clown",
            Self::Static => "static",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Intensity {
    Low,
    Medium,
    High,
}

/// How the kill shortcut chooses a target.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TargetingMode {
    /// The cursor must be on the creature's hitbox.
    Precise,
    /// The shot finds the nearest creature your weapon can kill — no precise aiming needed.
    Auto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnimationDef {
    pub frames: Vec<u32>,
    pub fps: f32,
    #[serde(rename = "loop")]
    pub loop_animation: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HitboxSize {
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatureDefinition {
    pub id: String,
    pub name: String,
    pub category: CreatureCategory,
    /// Sprite sheet file name.
    pub sprite: String,
    pub frame_width: u32,
    pub frame_height: u32,
    pub animations: HashMap<String, AnimationDef>,
    pub behaviour: String,
    pub enabled: bool,
    pub is_custom: bool,
    /// Relative selection weight (not a percentage).
    pub spawn_weight: u32,
    pub health: i32,
    pub hitbox: HitboxSize,
    pub display_scale: f32,
    pub movement_type: MovementType,
    /// Logical pixels per second.
    pub movement_speed: f32,
    pub spawn_animation: String,
    pub death_animation: String,
    /// `builtin:<name>` for bundled sheets, `asset:<id>` for Workshop imports.
    pub asset_path: String,
    /// Lifetime kills needed before this creature starts appearing (progression).
    #[serde(default)]
    pub unlock_kills: u32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Hitbox {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl Hitbox {
    pub fn contains(&self, px: f32, py: f32) -> bool {
        px >= self.x && px <= self.x + self.width && py >= self.y && py <= self.y + self.height
    }
}

/// Renderable view of a creature inside a snapshot.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatureInstance {
    pub id: String,
    pub definition_id: String,
    pub display_id: i32,
    pub x: f32,
    pub y: f32,
    pub velocity_x: f32,
    pub velocity_y: f32,
    pub angle: f32,
    pub alpha: f32,
    pub flip: bool,
    pub health: i32,
    pub state: CreatureState,
    pub current_animation: String,
    /// Milliseconds since the current animation started (drives SpriteAnimator).
    pub state_age_ms: u32,
    /// Milliseconds since spawn.
    pub spawn_age_ms: u32,
    pub hitbox: Hitbox,
    /// When set, a web line is drawn from `tether_y` down to the creature.
    pub tethered: bool,
    pub tether_y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveEffect {
    pub id: String,
    pub kind: String,
    pub display_id: i32,
    pub age_ms: u32,
    pub duration_ms: u32,
    pub seed: u32,
    /// Anchor as a fraction of the display (0..1).
    pub fx: f32,
    pub fy: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeaponDef {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub animation: String,
    pub cooldown_ms: u64,
    /// Empty means "all creatures".
    pub target_categories: Vec<CreatureCategory>,
    pub damage: i32,
    pub sound: String,
    pub description: String,
    /// Lifetime kills needed to use this weapon (progression).
    pub unlock_kills: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KillEvent {
    pub id: String,
    pub creature_id: String,
    pub creature_name: String,
    pub weapon_id: String,
    pub killed_at: String,
    pub display_id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ShotOutcome {
    Miss,
    Hit,
    Kill,
    Fizzle,
}

/// Emitted to the overlay of the display that was shot at.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShotEvent {
    pub display_id: i32,
    pub weapon_id: String,
    pub from_x: f32,
    pub from_y: f32,
    pub to_x: f32,
    pub to_y: f32,
    pub outcome: ShotOutcome,
    pub creature_id: Option<String>,
    pub definition_id: Option<String>,
    pub category: Option<CreatureCategory>,
    /// Kills in quick succession (0 when this shot did not kill).
    pub combo: u32,
    /// Kills in a row without a miss.
    pub streak: u32,
    /// Human-readable unlock messages triggered by this kill.
    pub unlocked: Vec<String>,
}

/// Horror effect definition. `max_flash_rate` is hard-capped at 3 flashes/second for
/// every effect (no area exemption). A flash is a relative luminance change of ~10% or
/// more passing through a dark state.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectDefinition {
    pub id: String,
    pub name: String,
    /// "blood" | "jumpscare" | "environmental"
    pub group: String,
    pub weight: u32,
    pub cooldown_sec: f32,
    pub duration_ms: u32,
    pub max_flash_rate: f32,
    pub flash_area: f32,
    /// Suppressed when reduced-motion is on.
    pub motion_heavy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSnapshot {
    pub tick: u64,
    pub tick_time: i64,
    pub creatures: Vec<CreatureInstance>,
    pub effects: Vec<ActiveEffect>,
    pub active_creature_count: u32,
    pub paused: bool,
    pub reduced_motion: bool,
    pub intensity: Intensity,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameStatus {
    pub overlay_active: bool,
    /// Why the overlay is dormant, phrased for the user (null when it is live).
    pub suspend_reason: Option<String>,
    pub paused: bool,
    pub intensity: Intensity,
    pub active_creature_count: u32,
    pub lifetime_kills: u64,
    pub locked: bool,
    pub suspended_fullscreen: bool,
    pub quiet_hours: bool,
    pub display_count: u32,
    pub shortcut: String,
    pub shortcut_registered: bool,
    pub panic_shortcut: String,
    pub panic_registered: bool,
    pub appearance_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub intensity: Intensity,
    pub paused: bool,
    pub overlay_enabled: bool,
    pub active_weapon_id: String,
    pub targeting: TargetingMode,
    pub kill_shortcut: String,
    /// Toggles "pause and hide everything". Empty disables it.
    pub panic_shortcut: String,
    pub audio: bool,
    pub audio_volume: f32,
    /// Theme song played when the dashboard is first opened.
    pub theme_music: bool,
    pub theme_music_volume: f32,
    pub reduced_motion: bool,
    pub autostart: bool,
    pub multi_monitor: bool,
    pub accepted_intrusive: bool,
    pub accepted_invasive: bool,
    pub spawn_min_interval_sec: u32,
    pub spawn_max_interval_sec: u32,
    pub max_simultaneous: u32,
    pub max_supported: u32,
    pub random_event_cooldown_sec: u32,
    /// Per-effect switches; an absent id means enabled.
    pub effects_enabled: HashMap<String, bool>,
    pub window_aware: bool,
    pub hide_on_fullscreen: bool,
    /// Keep the overlay out of screenshots and screen sharing.
    pub hide_from_capture: bool,
    pub quiet_hours_enabled: bool,
    /// Local time, "HH:MM".
    pub quiet_start: String,
    pub quiet_end: String,
    /// Weapons and bonus creatures unlock with lifetime kills. Off unlocks everything.
    pub progression_enabled: bool,
    /// The draggable pumpkin launcher in a screen corner that opens the dashboard.
    pub corner_launcher: bool,
    /// 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right.
    pub launcher_corner: u8,
    /// Index into the left-to-right monitor list; -1 means the primary monitor.
    pub launcher_monitor: i32,
    pub reskin_enabled: bool,
    pub reskin_wallpaper: bool,
    pub reskin_system_colors: bool,
    pub reskin_color_filter: bool,
    pub invasive_surface_drawing: bool,
    pub wallpaper_id: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            intensity: Intensity::Low,
            paused: false,
            overlay_enabled: true,
            active_weapon_id: "pistol".into(),
            // Forgiving by default: hit the shortcut and the nearest creature takes the shot.
            targeting: TargetingMode::Auto,
            kill_shortcut: "CommandOrControl+Shift+K".into(),
            panic_shortcut: "CommandOrControl+Alt+Shift+H".into(),
            audio: true,
            audio_volume: 0.6,
            theme_music: true,
            theme_music_volume: 0.7,
            reduced_motion: false,
            autostart: false,
            multi_monitor: false,
            accepted_intrusive: false,
            accepted_invasive: false,
            spawn_min_interval_sec: 20,
            spawn_max_interval_sec: 90,
            max_simultaneous: 3,
            max_supported: 8,
            random_event_cooldown_sec: 60,
            effects_enabled: HashMap::new(),
            window_aware: true,
            hide_on_fullscreen: true,
            hide_from_capture: true,
            quiet_hours_enabled: false,
            quiet_start: "22:00".into(),
            quiet_end: "07:00".into(),
            progression_enabled: true,
            corner_launcher: true,
            launcher_corner: 3,
            launcher_monitor: -1,
            reskin_enabled: false,
            reskin_wallpaper: false,
            reskin_system_colors: false,
            reskin_color_filter: false,
            invasive_surface_drawing: false,
            wallpaper_id: None,
        }
    }
}
