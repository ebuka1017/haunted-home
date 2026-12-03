//! Reusable movement behaviour modules. The engine only talks to the `Behavior` trait, so
//! a new creature type needs a new behaviour here and nothing else.

use super::entity::{CreatureState, MovementType};
use rand::rngs::StdRng;
use rand::Rng;
use std::f32::consts::{FRAC_PI_2, PI};

#[derive(Clone, Copy, Debug)]
pub struct Bounds {
    pub w: f32,
    pub h: f32,
}

/// Top edge of an open application window, in display-local logical pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Platform {
    pub id: u64,
    pub x: f32,
    pub y: f32,
    pub w: f32,
}

#[derive(Clone, Debug)]
pub struct Motion {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub angle: f32,
    pub alpha: f32,
    pub state: CreatureState,
    pub half_w: f32,
    pub half_h: f32,
    pub tethered: bool,
    /// Where the web thread is attached (top of the screen, or a window's top edge).
    pub tether_y: f32,
    /// The creature left the screen / finished its routine and should be removed.
    pub done: bool,
    /// Set for one update when the creature performs a scare (clown jump).
    pub scare: bool,
}

impl Motion {
    fn new(x: f32, y: f32, half_w: f32, half_h: f32) -> Self {
        Self {
            x,
            y,
            vx: 0.0,
            vy: 0.0,
            angle: 0.0,
            alpha: 1.0,
            state: CreatureState::Idle,
            half_w,
            half_h,
            tethered: false,
            tether_y: 0.0,
            done: false,
            scare: false,
        }
    }
}

pub trait Behavior: Send {
    fn update(&mut self, m: &mut Motion, dt: f32, b: Bounds, plats: &[Platform], rng: &mut StdRng);
}

fn jitter(rng: &mut StdRng, v: f32) -> f32 {
    v * rng.gen_range(0.85..1.15)
}

// ---------------------------------------------------------------- Spider

enum DropPhase {
    Descend,
    Hang,
    Rise,
}

enum SpiderMode {
    /// Walk the screen perimeter.
    Edge { edge: u8, dir: f32, s: f32, decided: bool, reverse_timer: f32 },
    /// Scurry across the screen.
    Cross { dx: f32, dy: f32, entered: bool, phase: f32 },
    /// Hang from a thread attached at `anchor` (0 = top of the screen, else a window's top edge).
    Drop { phase: DropPhase, anchor: f32, depth: f32, timer: f32, sway: f32 },
    /// Walk along the top edge (title bar) of an open window.
    Ledge { plat: u64, dir: f32 },
}

/// Leave a ledge heading down and away, as if scurrying off the window.
fn cross_from(dir: f32, rng: &mut StdRng) -> SpiderMode {
    let dx = dir * rng.gen_range(0.3..0.9);
    let dy = 1.0;
    let l = (dx * dx + dy * dy).sqrt();
    SpiderMode::Cross { dx: dx / l, dy: dy / l, entered: true, phase: rng.gen_range(0.0..6.28) }
}

pub struct SpiderBehavior {
    mode: SpiderMode,
    speed: f32,
    pause_timer: f32,
    pause_cooldown: f32,
}

impl SpiderBehavior {
    fn create(b: Bounds, hw: f32, hh: f32, speed: f32, plats: &[Platform], rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
        let speed = jitter(rng, speed);
        let mut m = Motion::new(0.0, 0.0, hw, hh);
        // Window tops that are wide enough and leave room below for a drop.
        let ledges: Vec<&Platform> = plats.iter().filter(|p| p.w > hw * 4.0 && p.y > hh * 1.5 && p.y < b.h - hh * 3.0).collect();
        let use_ledge = !ledges.is_empty() && rng.gen_bool(0.4);
        let roll: f32 = rng.gen();
        let mode = if use_ledge {
            let p = ledges[rng.gen_range(0..ledges.len())];
            m.x = p.x + rng.gen_range(0.15..0.85) * p.w;
            if rng.gen_bool(0.5) {
                m.y = p.y - hh * 0.55;
                let dir = if rng.gen_bool(0.5) { 1.0 } else { -1.0 };
                m.angle = if dir > 0.0 { 0.0 } else { PI };
                SpiderMode::Ledge { plat: p.id, dir }
            } else {
                m.y = p.y;
                m.tether_y = p.y;
                let depth = (p.y + rng.gen_range(140.0..380.0)).min(b.h - hh);
                SpiderMode::Drop { phase: DropPhase::Descend, anchor: p.y, depth, timer: 0.0, sway: rng.gen_range(0.0..6.28) }
            }
        } else if roll < 0.45 {
            let edge = rng.gen_range(0..4u8);
            let dir = if rng.gen_bool(0.5) { 1.0 } else { -1.0 };
            let len = if edge % 2 == 0 { b.w } else { b.h };
            let s = if dir > 0.0 { -hw } else { len + hw };
            SpiderMode::Edge { edge, dir, s, decided: false, reverse_timer: rng.gen_range(3.0..8.0) }
        } else if roll < 0.75 {
            // Scurry straight across the screen from one side to the other.
            let side = rng.gen_range(0..4);
            let (sx, sy, tx, ty) = match side {
                0 => (-hw, rng.gen_range(0.15..0.85) * b.h, b.w + hw, rng.gen_range(0.1..0.9) * b.h),
                1 => (b.w + hw, rng.gen_range(0.15..0.85) * b.h, -hw, rng.gen_range(0.1..0.9) * b.h),
                2 => (rng.gen_range(0.1..0.9) * b.w, -hh, rng.gen_range(0.1..0.9) * b.w, b.h + hh),
                _ => (rng.gen_range(0.1..0.9) * b.w, b.h + hh, rng.gen_range(0.1..0.9) * b.w, -hh),
            };
            m.x = sx;
            m.y = sy;
            let (dx, dy) = (tx - sx, ty - sy);
            let l = (dx * dx + dy * dy).sqrt().max(1.0);
            SpiderMode::Cross { dx: dx / l, dy: dy / l, entered: false, phase: rng.gen_range(0.0..6.28) }
        } else {
            m.x = rng.gen_range(0.1..0.9) * b.w;
            m.y = -hh;
            SpiderMode::Drop { phase: DropPhase::Descend, anchor: 0.0, depth: rng.gen_range(0.2..0.6) * b.h, timer: 0.0, sway: rng.gen_range(0.0..6.28) }
        };
        if let SpiderMode::Edge { edge, dir, s, .. } = &mode {
            edge_pose(*edge, *dir, *s, &mut m, b);
        }
        let s = SpiderBehavior { mode, speed, pause_timer: 0.0, pause_cooldown: rng.gen_range(2.0..6.0) };
        (Box::new(s), m)
    }
}

/// Position/heading for a spider walking the screen perimeter (clockwise parameter `s`).
fn edge_pose(edge: u8, dir: f32, s: f32, m: &mut Motion, b: Bounds) {
    let margin = m.half_h * 0.55;
    let (x, y, base) = match edge {
        0 => (s, margin, 0.0),
        1 => (b.w - margin, s, FRAC_PI_2),
        2 => (b.w - s, b.h - margin, PI),
        _ => (margin, b.h - s, -FRAC_PI_2),
    };
    m.x = x;
    m.y = y;
    m.angle = if dir > 0.0 { base } else { base + PI };
}

impl Behavior for SpiderBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, b: Bounds, plats: &[Platform], rng: &mut StdRng) {
        if !matches!(self.mode, SpiderMode::Drop { .. }) {
            if self.pause_timer > 0.0 {
                self.pause_timer -= dt;
                m.state = CreatureState::Idle;
                m.vx = 0.0;
                m.vy = 0.0;
                return;
            }
            self.pause_cooldown -= dt;
            if self.pause_cooldown <= 0.0 {
                self.pause_timer = rng.gen_range(0.4..1.3);
                self.pause_cooldown = rng.gen_range(2.5..6.0);
                return;
            }
        }
        let speed = self.speed;
        let mut next_mode: Option<SpiderMode> = None;
        match &mut self.mode {
            SpiderMode::Ledge { plat, dir } => {
                match plats.iter().find(|p| p.id == *plat) {
                    Some(p) => {
                        m.vx = *dir * speed;
                        m.vy = 0.0;
                        m.x += m.vx * dt;
                        let ground = p.y - m.half_h * 0.55;
                        let step = 400.0 * dt;
                        m.y += (ground - m.y).clamp(-step, step);
                        m.angle = if *dir > 0.0 { 0.0 } else { PI };
                        m.state = CreatureState::Crawling;
                        if m.x < p.x || m.x > p.x + p.w {
                            if rng.gen_bool(0.5) {
                                *dir = -*dir;
                                m.x = m.x.clamp(p.x, p.x + p.w);
                            } else {
                                next_mode = Some(cross_from(*dir, rng));
                            }
                        }
                    }
                    // The window moved or closed: scurry away from where it was.
                    None => next_mode = Some(cross_from(*dir, rng)),
                }
            }
            SpiderMode::Edge { edge, dir, s, decided, reverse_timer } => {
                *reverse_timer -= dt;
                if *reverse_timer <= 0.0 {
                    *reverse_timer = rng.gen_range(3.0..8.0);
                    if rng.gen_bool(0.3) {
                        *dir = -*dir;
                    }
                }
                let before = (m.x, m.y);
                *s += *dir * speed * dt;
                let len_of = |e: u8| if e % 2 == 0 { b.w } else { b.h };
                let len = len_of(*edge);
                if *s >= 0.0 && *s <= len {
                    *decided = false;
                }
                if *dir > 0.0 && *s > len && !*decided {
                    *decided = true;
                    if rng.gen_bool(0.4) {
                        *edge = (*edge + 1) % 4;
                        *s = 0.0;
                        *decided = false;
                    }
                } else if *dir < 0.0 && *s < 0.0 && !*decided {
                    *decided = true;
                    if rng.gen_bool(0.4) {
                        *edge = (*edge + 3) % 4;
                        *s = len_of(*edge);
                        *decided = false;
                    }
                }
                let len = len_of(*edge);
                if (*dir > 0.0 && *s > len + m.half_w) || (*dir < 0.0 && *s < -m.half_w) {
                    m.done = true;
                }
                m.state = CreatureState::Crawling;
                edge_pose(*edge, *dir, *s, m, b);
                m.vx = (m.x - before.0) / dt.max(1e-4);
                m.vy = (m.y - before.1) / dt.max(1e-4);
            }
            SpiderMode::Cross { dx, dy, entered, phase } => {
                *phase += dt * 3.0;
                let wob = (*phase).sin() * 0.25;
                let (ca, sa) = (wob.cos(), wob.sin());
                let (vx, vy) = (*dx * ca - *dy * sa, *dx * sa + *dy * ca);
                m.vx = vx * speed * 1.3;
                m.vy = vy * speed * 1.3;
                m.x += m.vx * dt;
                m.y += m.vy * dt;
                m.angle = m.vy.atan2(m.vx);
                m.state = CreatureState::Crawling;
                let inside = m.x > 0.0 && m.x < b.w && m.y > 0.0 && m.y < b.h;
                if inside {
                    *entered = true;
                } else if *entered {
                    m.done = true;
                }
            }
            SpiderMode::Drop { phase, anchor, depth, timer, sway } => {
                m.tethered = true;
                m.tether_y = *anchor;
                m.angle = FRAC_PI_2;
                *sway += dt * 1.6;
                match phase {
                    DropPhase::Descend => {
                        m.vy = speed * 1.8;
                        m.y += m.vy * dt;
                        m.state = CreatureState::Crawling;
                        if m.y >= *depth {
                            *phase = DropPhase::Hang;
                            *timer = rng.gen_range(1.2..3.0);
                        }
                    }
                    DropPhase::Hang => {
                        m.vy = 0.0;
                        m.y = *depth + (*sway).sin() * 6.0;
                        m.state = CreatureState::Idle;
                        *timer -= dt;
                        if *timer <= 0.0 {
                            *phase = DropPhase::Rise;
                        }
                    }
                    DropPhase::Rise => {
                        m.vy = -speed * 1.3;
                        m.y += m.vy * dt;
                        m.state = CreatureState::Crawling;
                        if *anchor > 0.0 {
                            // Climb back over the window edge and vanish behind it.
                            m.alpha = ((m.y - *anchor) / 40.0).clamp(0.0, 1.0);
                            if m.y <= *anchor {
                                m.done = true;
                            }
                        } else if m.y < -m.half_h {
                            m.done = true;
                        }
                    }
                }
            }
        }
        if let Some(mode) = next_mode {
            self.mode = mode;
        }
    }
}

// ------------------------------------------------------------- Cockroach

pub struct CockroachBehavior {
    speed: f32,
    heading: f32,
    run_timer: f32,
    stop_timer: f32,
    edge_cooldown: f32,
    entered: bool,
    life: f32,
}

impl CockroachBehavior {
    fn create(b: Bounds, hw: f32, hh: f32, speed: f32, rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
        let side = rng.gen_range(0..4);
        let (x, y) = match side {
            0 => (-hw, rng.gen_range(0.1..0.9) * b.h),
            1 => (b.w + hw, rng.gen_range(0.1..0.9) * b.h),
            2 => (rng.gen_range(0.1..0.9) * b.w, -hh),
            _ => (rng.gen_range(0.1..0.9) * b.w, b.h + hh),
        };
        let (tx, ty) = (rng.gen_range(0.2..0.8) * b.w, rng.gen_range(0.2..0.8) * b.h);
        let heading = (ty - y).atan2(tx - x);
        let mut m = Motion::new(x, y, hw, hh);
        m.angle = heading;
        let me = CockroachBehavior { speed: jitter(rng, speed), heading, run_timer: rng.gen_range(0.8..2.0), stop_timer: 0.0, edge_cooldown: 0.0, entered: false, life: 0.0 };
        (Box::new(me), m)
    }
}

impl Behavior for CockroachBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, b: Bounds, _plats: &[Platform], rng: &mut StdRng) {
        self.life += dt;
        self.edge_cooldown = (self.edge_cooldown - dt).max(0.0);
        if self.stop_timer > 0.0 {
            self.stop_timer -= dt;
            m.state = CreatureState::Idle;
            m.vx = 0.0;
            m.vy = 0.0;
            if self.stop_timer <= 0.0 {
                self.heading += rng.gen_range(-1.3..1.3);
            }
            return;
        }
        self.run_timer -= dt;
        if self.run_timer <= 0.0 && self.entered {
            self.stop_timer = rng.gen_range(0.2..0.9);
            self.run_timer = rng.gen_range(0.7..2.2);
            return;
        }
        if rng.gen_bool((0.7 * dt).clamp(0.0, 1.0) as f64) {
            self.heading += rng.gen_range(-1.0..1.0);
        }
        m.vx = self.heading.cos() * self.speed;
        m.vy = self.heading.sin() * self.speed;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.angle = self.heading;
        m.state = CreatureState::Crawling;

        let inside = m.x > 0.0 && m.x < b.w && m.y > 0.0 && m.y < b.h;
        if inside {
            self.entered = true;
        } else if self.entered && self.edge_cooldown <= 0.0 {
            if self.life > 25.0 || rng.gen_bool(0.55) {
                // Slip off around the edge.
                let far = m.x < -m.half_w * 2.0 || m.x > b.w + m.half_w * 2.0 || m.y < -m.half_h * 2.0 || m.y > b.h + m.half_h * 2.0;
                if far || self.life > 25.0 {
                    m.done = true;
                }
            } else {
                self.heading = (b.h / 2.0 - m.y).atan2(b.w / 2.0 - m.x) + rng.gen_range(-0.6..0.6);
                self.edge_cooldown = 1.0;
            }
        }
        if self.life > 40.0 {
            m.done = true;
        }
    }
}

// ----------------------------------------------------------------- Ghost

pub struct GhostBehavior {
    dir: f32,
    speed: f32,
    base_y: f32,
    drift: f32,
    t: f32,
    amp: f32,
}

impl GhostBehavior {
    fn create(b: Bounds, hw: f32, hh: f32, speed: f32, rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
        let dir = if rng.gen_bool(0.5) { 1.0 } else { -1.0 };
        let base_y = rng.gen_range(0.15..0.7) * b.h;
        let x = if dir > 0.0 { -hw } else { b.w + hw };
        let mut m = Motion::new(x, base_y, hw, hh);
        m.state = CreatureState::Floating;
        m.alpha = 0.0;
        let me = GhostBehavior { dir, speed: jitter(rng, speed), base_y, drift: rng.gen_range(-12.0..12.0), t: rng.gen_range(0.0..6.28), amp: rng.gen_range(25.0..60.0) };
        (Box::new(me), m)
    }
}

impl Behavior for GhostBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, b: Bounds, _plats: &[Platform], rng: &mut StdRng) {
        self.t += dt;
        self.drift = (self.drift + rng.gen_range(-6.0..6.0) * dt).clamp(-18.0, 18.0);
        self.base_y = (self.base_y + self.drift * dt).clamp(m.half_h, b.h - m.half_h);
        m.vx = self.dir * self.speed;
        m.x += m.vx * dt;
        let new_y = self.base_y + (self.t * 1.3).sin() * self.amp;
        m.vy = (new_y - m.y) / dt.max(1e-4);
        m.y = new_y;
        m.state = CreatureState::Floating;
        // Slow fade in and out, plus a fade envelope near the screen sides.
        let wave = 0.62 + 0.28 * (self.t * 0.9).sin();
        let edge = (m.x.min(b.w - m.x) / (b.w * 0.12)).clamp(0.0, 1.0);
        m.alpha = (wave * edge.max(0.15)).clamp(0.0, 0.92);
        if (self.dir > 0.0 && m.x > b.w + m.half_w) || (self.dir < 0.0 && m.x < -m.half_w) {
            m.done = true;
        }
    }
}

// --------------------------------------------------------- Frankenstein

pub struct FrankensteinBehavior {
    dir: f32,
    speed: f32,
    ledge: Option<u64>,
    falling: bool,
    pause_timer: f32,
    walk_timer: f32,
    life: f32,
}

impl FrankensteinBehavior {
    fn create(b: Bounds, hw: f32, hh: f32, speed: f32, plats: &[Platform], rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
        let wide: Vec<&Platform> = plats.iter().filter(|p| p.w > hw * 3.0 && p.y > hh * 2.0).collect();
        let mut dir = if rng.gen_bool(0.5) { 1.0 } else { -1.0 };
        let (x, y, ledge) = if !wide.is_empty() && rng.gen_bool(0.6) {
            let p = wide[rng.gen_range(0..wide.len())];
            (p.x + rng.gen_range(0.1..0.9) * p.w, p.y - hh, Some(p.id))
        } else {
            let x = if dir > 0.0 { -hw } else { b.w + hw };
            (x, b.h - hh - 4.0, None)
        };
        if ledge.is_some() && rng.gen_bool(0.5) {
            dir = -dir;
        }
        let mut m = Motion::new(x, y, hw, hh);
        m.state = CreatureState::Walking;
        let me = FrankensteinBehavior { dir, speed: jitter(rng, speed), ledge, falling: false, pause_timer: 0.0, walk_timer: rng.gen_range(4.0..9.0), life: 0.0 };
        (Box::new(me), m)
    }
}

impl Behavior for FrankensteinBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, b: Bounds, plats: &[Platform], rng: &mut StdRng) {
        self.life += dt;
        let floor = b.h - m.half_h - 4.0;

        if self.falling {
            m.vy += 1400.0 * dt;
            m.y += m.vy * dt;
            m.vx = 0.0;
            if m.y >= floor {
                m.y = floor;
                m.vy = 0.0;
                self.falling = false;
                self.ledge = None;
            }
            m.state = CreatureState::Idle;
            return;
        }

        // Look around: stop and idle for a moment.
        if self.pause_timer > 0.0 {
            self.pause_timer -= dt;
            m.state = CreatureState::Idle;
            m.vx = 0.0;
            m.vy = 0.0;
            return;
        }
        self.walk_timer -= dt;
        if self.walk_timer <= 0.0 {
            self.walk_timer = rng.gen_range(4.0..9.0);
            self.pause_timer = rng.gen_range(1.4..3.2);
            if rng.gen_bool(0.35) {
                self.dir = -self.dir;
            }
            return;
        }

        m.vx = self.dir * self.speed;
        m.x += m.vx * dt;
        m.state = CreatureState::Walking;

        if let Some(id) = self.ledge {
            match plats.iter().find(|p| p.id == id) {
                Some(p) => {
                    let ground = p.y - m.half_h;
                    let step = 500.0 * dt;
                    m.y += (ground - m.y).clamp(-step, step);
                    if m.x < p.x || m.x > p.x + p.w {
                        if rng.gen_bool(0.6) || self.life > 40.0 {
                            self.dir = if m.x < p.x { 1.0 } else { -1.0 };
                            m.x = m.x.clamp(p.x, p.x + p.w);
                        } else {
                            self.falling = true;
                            m.vy = 0.0;
                        }
                    }
                }
                None => {
                    // The window moved or closed under our feet.
                    self.falling = true;
                    m.vy = 0.0;
                }
            }
        } else {
            m.y = floor;
            if (self.dir > 0.0 && m.x > b.w + m.half_w) || (self.dir < 0.0 && m.x < -m.half_w) {
                m.done = true;
            }
        }
        if self.life > 120.0 {
            m.done = true;
        }
    }
}

// ----------------------------------------------------------------- Clown

pub struct ClownBehavior {
    t: f32,
    base_y: f32,
    jumped: bool,
}

impl ClownBehavior {
    fn create(b: Bounds, hw: f32, hh: f32, rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
        let x = rng.gen_range(0.12..0.88) * b.w;
        let y = rng.gen_range(0.45..0.85) * b.h;
        let mut m = Motion::new(x, y.max(hh + 160.0).min(b.h - hh), hw, hh);
        m.alpha = 0.0;
        let base_y = m.y;
        (Box::new(ClownBehavior { t: 0.0, base_y, jumped: false }), m)
    }
}

impl Behavior for ClownBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, _b: Bounds, _plats: &[Platform], _rng: &mut StdRng) {
        self.t += dt;
        m.scare = false;
        let t = self.t;
        if t < 0.7 {
            m.state = CreatureState::Idle;
            m.alpha = (t / 0.4).min(1.0);
        } else if t < 1.9 {
            m.state = CreatureState::Attacking;
            let p = (t - 0.7) / 1.2;
            m.y = self.base_y - 150.0 * (PI * p).sin();
            if !self.jumped {
                self.jumped = true;
                m.scare = true;
            }
        } else if t < 3.2 {
            m.y = self.base_y;
            m.state = CreatureState::Idle;
        } else {
            m.state = CreatureState::Idle;
            m.alpha = (1.0 - (t - 3.2) / 0.7).max(0.0);
            if t >= 3.9 {
                m.done = true;
            }
        }
    }
}

// ---------------------------------------------------------------- Static

pub struct StaticBehavior {
    t: f32,
    lifetime: f32,
}

impl Behavior for StaticBehavior {
    fn update(&mut self, m: &mut Motion, dt: f32, _b: Bounds, _plats: &[Platform], _rng: &mut StdRng) {
        self.t += dt;
        m.state = CreatureState::Idle;
        m.alpha = ((self.lifetime - self.t) / 0.5).clamp(0.0, 1.0).min((self.t / 0.4).min(1.0));
        if self.t >= self.lifetime {
            m.done = true;
        }
    }
}

/// Build the behaviour (and initial motion) for a movement type.
pub fn create_behavior(kind: MovementType, b: Bounds, half: (f32, f32), speed: f32, plats: &[Platform], rng: &mut StdRng) -> (Box<dyn Behavior>, Motion) {
    let (hw, hh) = half;
    match kind {
        MovementType::Spider => SpiderBehavior::create(b, hw, hh, speed, plats, rng),
        MovementType::Cockroach => CockroachBehavior::create(b, hw, hh, speed, rng),
        MovementType::Ghost => GhostBehavior::create(b, hw, hh, speed, rng),
        MovementType::Frankenstein => FrankensteinBehavior::create(b, hw, hh, speed, plats, rng),
        MovementType::Clown => ClownBehavior::create(b, hw, hh, rng),
        MovementType::Static => {
            let m = Motion::new(rng.gen_range(0.1..0.9) * b.w, rng.gen_range(0.2..0.85) * b.h, hw, hh);
            (Box::new(StaticBehavior { t: 0.0, lifetime: 7.0 }), m)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::SeedableRng;

    const B: Bounds = Bounds { w: 1920.0, h: 1080.0 };

    fn run(kind: MovementType, seed: u64, secs: f32, plats: &[Platform]) -> (Motion, bool) {
        let mut rng = StdRng::seed_from_u64(seed);
        let (mut beh, mut m) = create_behavior(kind, B, (40.0, 40.0), 120.0, plats, &mut rng);
        let dt = 1.0 / 30.0;
        let mut t = 0.0;
        while t < secs && !m.done {
            beh.update(&mut m, dt, B, plats, &mut rng);
            assert!(m.x.is_finite() && m.y.is_finite(), "{kind:?} produced non-finite position");
            assert!(m.x > -400.0 && m.x < B.w + 400.0 && m.y > -400.0 && m.y < B.h + 400.0, "{kind:?} wandered off: {} {}", m.x, m.y);
            t += dt;
        }
        (m.clone(), m.done)
    }

    #[test]
    fn every_behavior_stays_near_the_screen() {
        for kind in [MovementType::Spider, MovementType::Cockroach, MovementType::Ghost, MovementType::Frankenstein, MovementType::Clown, MovementType::Static] {
            for seed in 0..40 {
                run(kind, seed, 90.0, &[]);
            }
        }
    }

    #[test]
    fn clown_appears_jumps_and_disappears() {
        let mut rng = StdRng::seed_from_u64(1);
        let (mut beh, mut m) = create_behavior(MovementType::Clown, B, (40.0, 70.0), 0.0, &[], &mut rng);
        let mut scared = 0;
        let mut t = 0.0;
        while !m.done && t < 10.0 {
            beh.update(&mut m, 1.0 / 30.0, B, &[], &mut rng);
            if m.scare {
                scared += 1;
            }
            t += 1.0 / 30.0;
        }
        assert!(m.done, "clown should disappear");
        assert_eq!(scared, 1, "clown scares exactly once");
        assert!(t < 5.0);
    }

    #[test]
    fn ghost_floats_with_sine_motion_and_exits() {
        let mut rng = StdRng::seed_from_u64(9);
        let (mut beh, mut m) = create_behavior(MovementType::Ghost, B, (45.0, 60.0), 120.0, &[], &mut rng);
        let (mut min_y, mut max_y) = (f32::MAX, f32::MIN);
        let mut steps = 0;
        while !m.done && steps < 30 * 120 {
            beh.update(&mut m, 1.0 / 30.0, B, &[], &mut rng);
            min_y = min_y.min(m.y);
            max_y = max_y.max(m.y);
            assert_eq!(m.state, CreatureState::Floating);
            steps += 1;
        }
        assert!(m.done);
        assert!(max_y - min_y > 20.0, "ghost should bob vertically");
    }

    #[test]
    fn different_types_use_different_motion() {
        let spider = run(MovementType::Spider, 3, 5.0, &[]).0;
        let roach = run(MovementType::Cockroach, 3, 5.0, &[]).0;
        assert_ne!((spider.vx, spider.vy), (roach.vx, roach.vy));
    }

    #[test]
    fn frankenstein_walks_on_a_window_top_and_falls_when_it_vanishes() {
        let plat = [Platform { id: 7, x: 500.0, y: 400.0, w: 800.0 }];
        let mut found_ledge = false;
        for seed in 0..60 {
            let mut rng = StdRng::seed_from_u64(seed);
            let (mut beh, mut m) = create_behavior(MovementType::Frankenstein, B, (48.0, 85.0), 40.0, &plat, &mut rng);
            if (m.y - (400.0 - 85.0)).abs() > 1.0 {
                continue;
            }
            found_ledge = true;
            for _ in 0..60 {
                beh.update(&mut m, 1.0 / 30.0, B, &plat, &mut rng);
            }
            assert!((m.y - 315.0).abs() < 2.0, "should stand on the window top, y={}", m.y);
            // The window disappears; he must fall to the floor.
            for _ in 0..200 {
                beh.update(&mut m, 1.0 / 30.0, B, &[], &mut rng);
            }
            assert!(m.y > 800.0, "should have fallen, y={}", m.y);
            break;
        }
        assert!(found_ledge, "expected at least one seed to choose the ledge");
    }

    #[test]
    fn spider_walks_window_title_bars_and_drops_from_window_edges() {
        let plat = [Platform { id: 3, x: 400.0, y: 500.0, w: 900.0 }];
        let (half, dt) = (42.0, 1.0 / 30.0);
        let (mut walked, mut dropped) = (false, false);
        for seed in 0..300 {
            let mut rng = StdRng::seed_from_u64(seed);
            let (mut beh, mut m) = create_behavior(MovementType::Spider, B, (half, half), 95.0, &plat, &mut rng);
            let ground = 500.0 - half * 0.55;
            if (m.y - ground).abs() < 0.5 && m.tether_y == 0.0 && !walked {
                // Confirm it is really walking the ledge (a cross-mode spider that happens to
                // start at this height moves off it on the first step).
                beh.update(&mut m, dt, B, &plat, &mut rng);
                if (m.y - ground).abs() > 2.0 {
                    continue;
                }
                walked = true;
                for _ in 0..20 {
                    let on_ledge = m.x >= 400.0 && m.x <= 1300.0;
                    beh.update(&mut m, dt, B, &plat, &mut rng);
                    // While on the window it tracks the title bar; it never floats above it.
                    assert!(m.y >= ground - 1.0, "spider floated above the title bar, y={}", m.y);
                    if on_ledge {
                        assert!(m.y <= ground + 2.0, "spider left the title bar early, y={}", m.y);
                    }
                }
                // The window closes: the spider scurries off and eventually leaves the screen.
                let mut t = 0.0;
                while !m.done && t < 60.0 {
                    beh.update(&mut m, dt, B, &[], &mut rng);
                    t += dt;
                }
                assert!(m.done, "spider should leave after its window vanished");
            } else if m.tether_y == 500.0 && !dropped {
                dropped = true;
                let mut t = 0.0;
                while !m.done && t < 30.0 {
                    beh.update(&mut m, dt, B, &plat, &mut rng);
                    // It climbs back to the window edge and stops there (at most one frame of
                    // overshoot), rather than flying off the top of the screen.
                    assert!(m.y >= 500.0 - 6.0, "a window drop climbed well above its anchor, y={}", m.y);
                    assert_eq!(m.tether_y, 500.0);
                    t += dt;
                }
                assert!(m.done, "spider should climb back behind the window");
            }
        }
        assert!(walked && dropped, "walked={walked} dropped={dropped}");
    }
}
