import { describe, expect, it } from "vitest";
import { SnapshotBuffer } from "./SnapshotBuffer";
import type { CreatureInstance, GameSnapshot } from "@/types";

function creature(id: string, x: number, y: number, displayId = 0): CreatureInstance {
  return {
    id,
    definitionId: "spider",
    displayId,
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    angle: 0,
    alpha: 1,
    flip: false,
    health: 1,
    state: "crawling",
    currentAnimation: "crawl",
    stateAgeMs: 0,
    spawnAgeMs: 0,
    hitbox: { x, y, width: 10, height: 10 },
    tethered: false,
    tetherY: 0,
  };
}

function snap(creatures: CreatureInstance[]): GameSnapshot {
  return { tick: 0, tickTime: 0, creatures, effects: [], activeCreatureCount: creatures.length, paused: false, reducedMotion: false, intensity: "low" };
}

describe("SnapshotBuffer", () => {
  it("interpolates position halfway between two snapshots", () => {
    const b = new SnapshotBuffer();
    b.push(snap([creature("a", 0, 0)]), 0);
    b.push(snap([creature("a", 100, 50)]), 33);
    // 16.5 ms after the latest snapshot = halfway through a 33 ms interval.
    const [c] = b.sample(33 + 16.5, 0);
    expect(c.x).toBeCloseTo(50, 0);
    expect(c.y).toBeCloseTo(25, 0);
  });

  it("clamps interpolation at the target and never extrapolates", () => {
    const b = new SnapshotBuffer();
    b.push(snap([creature("a", 0, 0)]), 0);
    b.push(snap([creature("a", 100, 0)]), 33);
    const [c] = b.sample(33 + 200, 0); // well past the next expected snapshot
    expect(c.x).toBe(100);
  });

  it("shows a brand-new creature at its exact position", () => {
    const b = new SnapshotBuffer();
    b.push(snap([]), 0);
    b.push(snap([creature("new", 42, 7)]), 33);
    const [c] = b.sample(40, 0);
    expect(c.x).toBe(42);
    expect(c.y).toBe(7);
  });

  it("returns only creatures on the requested display", () => {
    const b = new SnapshotBuffer();
    b.push(snap([creature("a", 0, 0, 0), creature("b", 0, 0, 1)]), 0);
    b.push(snap([creature("a", 10, 0, 0), creature("b", 10, 0, 1)]), 33);
    expect(b.sample(40, 0).map((c) => c.id)).toEqual(["a"]);
    expect(b.sample(40, 1).map((c) => c.id)).toEqual(["b"]);
  });

  it("advances the animation clock past the last snapshot", () => {
    const b = new SnapshotBuffer();
    const c0 = creature("a", 0, 0);
    c0.stateAgeMs = 100;
    b.push(snap([c0]), 0);
    b.push(snap([{ ...c0, stateAgeMs: 133 }]), 33);
    const [c] = b.sample(33 + 20, 0);
    expect(c.renderStateAgeMs).toBeCloseTo(153, 0);
  });
});
