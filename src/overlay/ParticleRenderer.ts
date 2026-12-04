export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  /** RGB triple, alpha is derived from remaining life. */
  rgb: [number, number, number];
  gravity: number;
  drag: number;
  grow: number;
  additive: boolean;
  alpha: number;
}

const DEFAULTS = { vx: 0, vy: 0, life: 0.6, size: 3, gravity: 0, drag: 0, grow: 0, additive: false, alpha: 1 };

/** One shared, capped particle pool. Hard-limited so memory cannot grow over time. */
export class ParticleRenderer {
  static readonly MAX = 1500;
  private items: Particle[] = [];

  get count(): number {
    return this.items.length;
  }

  emit(p: Partial<Particle> & { x: number; y: number; rgb: [number, number, number] }): void {
    const d = { ...DEFAULTS, ...p, maxLife: p.life ?? DEFAULTS.life } as Particle;
    d.life = d.maxLife;
    if (this.items.length >= ParticleRenderer.MAX) this.items.shift();
    this.items.push(d);
  }

  burst(x: number, y: number, count: number, make: (i: number) => Partial<Particle> & { rgb: [number, number, number] }): void {
    for (let i = 0; i < count; i++) this.emit({ x, y, ...make(i) });
  }

  update(dt: number): void {
    const keep: Particle[] = [];
    for (const p of this.items) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.gravity * dt;
      if (p.drag > 0) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.grow * dt;
      keep.push(p);
    }
    this.items = keep;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.items.length === 0) return;
    ctx.save();
    let additive = false;
    for (const p of this.items) {
      if (p.additive !== additive) {
        additive = p.additive;
        ctx.globalCompositeOperation = additive ? "lighter" : "source-over";
      }
      const k = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, Math.min(1, k * p.alpha));
      ctx.fillStyle = `rgb(${p.rgb[0]},${p.rgb[1]},${p.rgb[2]})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.3, p.size * (additive ? 0.6 + k * 0.4 : 1)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  clear(): void {
    this.items = [];
  }
}
