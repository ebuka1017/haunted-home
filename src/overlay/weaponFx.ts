import type { ShotEvent } from "@/types";
import { ParticleRenderer } from "./ParticleRenderer";
import { mulberry32 } from "./effects/util";

interface Fx {
  shot: ShotEvent;
  start: number;
  /** ms until the weapon "lands". */
  travel: number;
  /** total lifetime in ms. */
  total: number;
  seed: number;
  arrived: boolean;
  lastEmit: number;
}

interface Stain {
  x: number;
  y: number;
  start: number;
  seed: number;
  size: number;
}

const BLOOD: [number, number, number] = [150, 12, 16];
const DARK_BLOOD: [number, number, number] = [92, 6, 10];
const STAIN_MS = 7000;

function dist(s: ShotEvent): number {
  return Math.hypot(s.toX - s.fromX, s.toY - s.fromY);
}

/** Visuals for each weapon plus the shared impact effects. Pure canvas, no assets. */
export class WeaponFx {
  readonly particles = new ParticleRenderer();
  private items: Fx[] = [];
  private stains: Stain[] = [];
  private lastUpdate = 0;

  get active(): boolean {
    return this.items.length > 0 || this.stains.length > 0 || this.particles.count > 0;
  }

  spawn(shot: ShotEvent, now: number): void {
    const d = dist(shot);
    const travelMs: Record<string, number> = {
      pistol: Math.min(300, Math.max(70, d / 3.2)),
      shoe: 280,
      electric: 90,
      flamethrower: 220,
      holywater: Math.min(420, Math.max(160, d / 1.6)),
    };
    const totals: Record<string, number> = { pistol: 0, shoe: 900, electric: 520, flamethrower: 900, holywater: 800 };
    const travel = d < 6 && shot.weaponId !== "shoe" ? 0 : travelMs[shot.weaponId] ?? 150;
    this.items.push({
      shot,
      start: now,
      travel,
      total: Math.max(travel + 400, totals[shot.weaponId] ?? 700),
      seed: Math.floor(Math.random() * 1e9),
      arrived: false,
      lastEmit: now,
    });
    if (this.items.length > 12) this.items.shift();
  }

  private impact(f: Fx, now: number): void {
    const { shot } = f;
    const { toX: x, toY: y } = shot;
    const p = this.particles;
    const r = mulberry32(f.seed);
    f.arrived = true;
    if (shot.outcome === "fizzle") {
      p.burst(x, y, 14, () => ({ vx: (r() - 0.5) * 90, vy: -20 - r() * 50, life: 0.7 + r() * 0.4, size: 6 + r() * 8, grow: 14, rgb: [150, 150, 158], alpha: 0.5 }));
      return;
    }
    switch (shot.weaponId) {
      case "pistol":
        p.burst(x, y, 12, () => {
          const a = r() * Math.PI * 2;
          const s = 120 + r() * 260;
          return { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.2 + r() * 0.2, size: 1.8, rgb: [255, 200, 90], additive: true, drag: 3 };
        });
        break;
      case "shoe":
        p.burst(x, y + 20, 22, () => {
          const a = Math.PI + r() * Math.PI;
          const s = 60 + r() * 180;
          return { vx: Math.cos(a) * s * 1.4, vy: Math.sin(a) * s * 0.35, life: 0.5 + r() * 0.4, size: 4 + r() * 6, grow: 10, rgb: [150, 140, 125], alpha: 0.6, drag: 2 };
        });
        break;
      case "electric":
        p.burst(x, y, 18, () => {
          const a = r() * Math.PI * 2;
          const s = 80 + r() * 220;
          return { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + r() * 0.3, size: 1.6, rgb: [150, 220, 255], additive: true, drag: 2 };
        });
        break;
      case "flamethrower":
        p.burst(x, y, 30, () => ({ vx: (r() - 0.5) * 120, vy: -40 - r() * 140, life: 0.4 + r() * 0.5, size: 6 + r() * 9, grow: -6, rgb: [255, 130 + Math.floor(r() * 90), 30], additive: true, alpha: 0.9 }));
        break;
      case "holywater":
        p.burst(x, y, 26, () => {
          const a = r() * Math.PI * 2;
          const s = 40 + r() * 140;
          return { vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.5 + r() * 0.5, size: 2 + r() * 3, rgb: [200, 235, 255], additive: true, gravity: -20 };
        });
        break;
    }
    if (shot.outcome === "kill" || shot.outcome === "hit") {
      const n = shot.outcome === "kill" ? 26 : 9;
      const colourless = shot.category === "ghost" && shot.weaponId === "holywater";
      p.burst(x, y, colourless ? 0 : n, () => {
        const a = r() * Math.PI * 2;
        const s = 60 + r() * 260;
        return { vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, life: 0.45 + r() * 0.6, size: 1.8 + r() * 3.4, rgb: r() > 0.5 ? BLOOD : DARK_BLOOD, gravity: 700, drag: 0.6 };
      });
      if (shot.outcome === "kill" && !colourless && shot.category !== "ghost") this.stains.push({ x, y, start: now, seed: f.seed, size: 34 + r() * 30 });
      if (this.stains.length > 30) this.stains.shift();
    }
    void now;
  }

  update(now: number): void {
    const dt = this.lastUpdate ? Math.min(0.05, (now - this.lastUpdate) / 1000) : 0.016;
    this.lastUpdate = now;
    for (const f of this.items) {
      const age = now - f.start;
      if (!f.arrived && age >= f.travel) this.impact(f, now);
      // Flamethrower streams particles from the cursor to the target.
      if (f.shot.weaponId === "flamethrower" && age < 500 && now - f.lastEmit >= 16) {
        f.lastEmit = now;
        const { fromX, fromY, toX, toY } = f.shot;
        const len = Math.hypot(toX - fromX, toY - fromY) || 1;
        const dx = (toX - fromX) / len;
        const dy = (toY - fromY) / len;
        const reach = Math.min(1, age / Math.max(60, f.travel));
        for (let i = 0; i < 5; i++) {
          const spread = (Math.random() - 0.5) * 70;
          const sp = Math.min(len, 260 + Math.random() * 320);
          this.particles.emit({
            x: fromX + dx * 20 * reach,
            y: fromY + dy * 20 * reach,
            vx: dx * sp * 2 + -dy * spread,
            vy: dy * sp * 2 + dx * spread,
            life: Math.min(0.35, (len / (sp * 2)) + 0.05),
            size: 5 + Math.random() * 7,
            grow: 12,
            rgb: [255, 90 + Math.floor(Math.random() * 130), 20],
            additive: true,
            alpha: 0.85,
          });
        }
      }
    }
    this.items = this.items.filter((f) => now - f.start < f.total);
    this.stains = this.stains.filter((s) => now - s.start < STAIN_MS);
    this.particles.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D, now: number): void {
    for (const s of this.stains) this.drawStain(ctx, s, now);
    for (const f of this.items) {
      const age = now - f.start;
      switch (f.shot.weaponId) {
        case "pistol":
          this.drawBullet(ctx, f, age);
          break;
        case "shoe":
          this.drawShoe(ctx, f, age);
          break;
        case "electric":
          this.drawLightning(ctx, f, age);
          break;
        case "holywater":
          this.drawHoly(ctx, f, age);
          break;
      }
    }
    this.particles.draw(ctx);
  }

  private drawStain(ctx: CanvasRenderingContext2D, s: Stain, now: number): void {
    const k = (now - s.start) / STAIN_MS;
    const r = mulberry32(s.seed);
    // The pool spreads fast at first, holds dark and wide, then fades over the last third.
    const spread = Math.min(1, k * 5);
    const grow = 0.55 + spread * 0.75 + k * 0.4;
    const alpha = Math.max(0, 0.82 * (1 - Math.max(0, (k - 0.65) / 0.35)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#6e0a0e";
    // Main pool, slightly oval so it reads as settled liquid.
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.size * grow, s.size * grow * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    // A darker centre for depth.
    ctx.fillStyle = "#4e0608";
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.size * grow * 0.55, s.size * grow * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Satellite spatter and trailing droplets around the pool.
    ctx.fillStyle = "#6e0a0e";
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2;
      const d = s.size * grow * (0.9 + r() * 1.5);
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, (2 + r() * 7) * (0.6 + spread * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBullet(ctx: CanvasRenderingContext2D, f: Fx, age: number): void {
    const { fromX, fromY, toX, toY } = f.shot;
    if (age < 80) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(fromX, fromY, 0, fromX, fromY, 16);
      g.addColorStop(0, `rgba(255,220,140,${0.9 * (1 - age / 80)})`);
      g.addColorStop(1, "rgba(255,160,40,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fromX, fromY, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (f.travel <= 0 || age > f.travel) return;
    const t = age / f.travel;
    const x = fromX + (toX - fromX) * t;
    const y = fromY + (toY - fromY) * t;
    const len = Math.hypot(toX - fromX, toY - fromY) || 1;
    const dx = (toX - fromX) / len;
    const dy = (toY - fromY) / len;
    const tail = Math.min(46, len * t);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(x - dx * tail, y - dy * tail, x, y);
    g.addColorStop(0, "rgba(255,170,60,0)");
    g.addColorStop(1, "rgba(255,235,170,0.95)");
    ctx.strokeStyle = g;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - dx * tail, y - dy * tail);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawShoe(ctx: CanvasRenderingContext2D, f: Fx, age: number): void {
    const { toX, toY } = f.shot;
    const fall = Math.min(1, age / f.travel);
    const sinceImpact = Math.max(0, age - f.travel);
    const y = toY - 480 * (1 - fall * fall) - 6;
    const squash = sinceImpact > 0 ? Math.max(0.55, 1 - sinceImpact / 90) : 1;
    const alpha = sinceImpact > 400 ? Math.max(0, 1 - (sinceImpact - 400) / 400) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(toX, y);
    ctx.scale(1, squash);
    // Sole.
    ctx.fillStyle = "#1b1b1f";
    ctx.beginPath();
    ctx.roundRect(-70, 22, 150, 24, 10);
    ctx.fill();
    // Upper.
    const g = ctx.createLinearGradient(0, -30, 0, 24);
    g.addColorStop(0, "#5b3a25");
    g.addColorStop(1, "#2e1c11");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-64, 24);
    ctx.lineTo(-64, -20);
    ctx.quadraticCurveTo(-50, -44, -20, -40);
    ctx.quadraticCurveTo(10, -10, 50, -6);
    ctx.quadraticCurveTo(84, 0, 80, 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-8 + i * 14, -28 + i * 8);
      ctx.lineTo(8 + i * 14, -18 + i * 8);
      ctx.stroke();
    }
    ctx.restore();
    if (sinceImpact > 0 && sinceImpact < 380) {
      const k = sinceImpact / 380;
      ctx.save();
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.strokeStyle = "#b8ad9a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(toX, toY + 30, 20 + k * 110, 6 + k * 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawLightning(ctx: CanvasRenderingContext2D, f: Fx, age: number): void {
    const { toX, toY } = f.shot;
    // Strike from above the target so the arc is visible even when the cursor is on it.
    const fromX = Math.hypot(f.shot.toX - f.shot.fromX, f.shot.toY - f.shot.fromY) > 20 ? f.shot.fromX : toX + 60;
    const fromY = Math.hypot(f.shot.toX - f.shot.fromX, f.shot.toY - f.shot.fromY) > 20 ? f.shot.fromY : toY - 320;
    const step = Math.floor(age / 70);
    const r = mulberry32(f.seed + step * 7919);
    const segs = 14;
    const len = Math.hypot(toX - fromX, toY - fromY) || 1;
    const nx = -(toY - fromY) / len;
    const ny = (toX - fromX) / len;
    const pts: [number, number][] = [[fromX, fromY]];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const off = (r() - 0.5) * 42 * Math.sin(t * Math.PI);
      pts.push([fromX + (toX - fromX) * t + nx * off, fromY + (toY - fromY) * t + ny * off]);
    }
    pts.push([toX, toY]);
    // Smooth envelope: no strobing, brightness is constant while the shape re-forms.
    const env = Math.min(1, age / 50) * Math.min(1, Math.max(0, (f.total - age) / 160));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [w, c, a] of [[14, "80,150,255", 0.2], [6, "130,200,255", 0.45], [2.2, "240,250,255", 0.95]] as const) {
      ctx.strokeStyle = `rgba(${c},${a * env})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHoly(ctx: CanvasRenderingContext2D, f: Fx, age: number): void {
    const { fromX, fromY, toX, toY } = f.shot;
    const r = mulberry32(f.seed);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (f.travel > 0 && age < f.travel + 60) {
      for (let i = 0; i < 7; i++) {
        const lag = i * 0.045;
        const t = Math.min(1, Math.max(0, age / f.travel - lag));
        const x = fromX + (toX - fromX) * t + (r() - 0.5) * 14;
        const y = fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * 60 + (r() - 0.5) * 10;
        ctx.fillStyle = `rgba(190,225,255,${t > 0 && t < 1 ? 0.9 : 0})`;
        ctx.beginPath();
        ctx.arc(x, y, 3.2 - i * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const since = age - f.travel;
    if (since > 0 && since < 600) {
      const k = since / 600;
      const g = ctx.createRadialGradient(toX, toY, 0, toX, toY, 20 + k * 90);
      g.addColorStop(0, `rgba(210,240,255,${0.5 * (1 - k)})`);
      g.addColorStop(1, "rgba(150,210,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(toX, toY, 20 + k * 90, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
