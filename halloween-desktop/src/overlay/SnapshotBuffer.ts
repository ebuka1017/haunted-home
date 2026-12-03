import type { CreatureInstance, GameSnapshot } from "@/types";

export interface RenderCreature extends CreatureInstance {
  /** State age advanced to "now" so animations stay smooth between snapshots. */
  renderStateAgeMs: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Keeps the two most recent snapshots and interpolates between them, so a 30 Hz simulation
 * renders smoothly at the display's refresh rate. Rendering runs one snapshot interval behind
 * the newest data and never extrapolates.
 */
export class SnapshotBuffer {
  private prev: { snap: GameSnapshot; at: number } | null = null;
  private latest: { snap: GameSnapshot; at: number } | null = null;

  push(snap: GameSnapshot, now: number): void {
    this.prev = this.latest;
    this.latest = { snap, at: now };
  }

  clear(): void {
    this.prev = null;
    this.latest = null;
  }

  get latestSnapshot(): GameSnapshot | null {
    return this.latest?.snap ?? null;
  }

  get receivedAt(): number {
    return this.latest?.at ?? 0;
  }

  /** Creatures for `displayId` at time `now` (performance.now clock). */
  sample(now: number, displayId: number): RenderCreature[] {
    if (!this.latest) return [];
    const { snap, at } = this.latest;
    const interval = this.prev ? Math.min(120, Math.max(10, at - this.prev.at)) : 33;
    const t = Math.min(1, Math.max(0, (now - at) / interval));
    const before = new Map<string, CreatureInstance>();
    if (this.prev) for (const c of this.prev.snap.creatures) before.set(c.id, c);
    const sinceReceive = Math.max(0, now - at);
    const out: RenderCreature[] = [];
    for (const c of snap.creatures) {
      if (c.displayId !== displayId) continue;
      const p = before.get(c.id);
      out.push({
        ...c,
        x: p ? lerp(p.x, c.x, t) : c.x,
        y: p ? lerp(p.y, c.y, t) : c.y,
        angle: p ? lerpAngle(p.angle, c.angle, t) : c.angle,
        alpha: p ? lerp(p.alpha, c.alpha, t) : c.alpha,
        renderStateAgeMs: c.stateAgeMs + sinceReceive,
      });
    }
    return out;
  }
}
