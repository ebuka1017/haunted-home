import { describe, expect, it, vi } from "vitest";
import { SpriteAnimator } from "./SpriteAnimator";
import type { AnimationMetadata } from "@/types";

const meta: AnimationMetadata = {
  frameWidth: 32,
  frameHeight: 32,
  animations: {
    idle: { frames: [0, 1, 2, 3], fps: 8, loop: true },
    crawl: { frames: [4, 5, 6, 7], fps: 12, loop: true },
    death: { frames: [8, 9, 10], fps: 10, loop: false },
  },
};

describe("SpriteAnimator.sample", () => {
  it("advances a looping animation by fps and wraps", () => {
    const def = meta.animations.idle;
    expect(SpriteAnimator.sample(def, 0).index).toBe(0);
    expect(SpriteAnimator.sample(def, 125).index).toBe(1); // 1/8 s
    expect(SpriteAnimator.sample(def, 375).index).toBe(3);
    expect(SpriteAnimator.sample(def, 500).index).toBe(0); // wraps
    expect(SpriteAnimator.sample(def, 500).finished).toBe(false);
  });

  it("clamps a non-looping animation at the last frame and reports finished", () => {
    const def = meta.animations.death; // 3 frames at 10 fps -> 300 ms
    expect(SpriteAnimator.sample(def, 0).index).toBe(8);
    expect(SpriteAnimator.sample(def, 250).index).toBe(10);
    const end = SpriteAnimator.sample(def, 400);
    expect(end.index).toBe(10);
    expect(end.finished).toBe(true);
  });

  it("treats an empty frame list as finished", () => {
    expect(SpriteAnimator.sample({ frames: [], fps: 10, loop: true }, 100).finished).toBe(true);
  });
});

describe("SpriteAnimator transitions", () => {
  it("fires onComplete once and transitions to the queued animation", () => {
    const a = new SpriteAnimator(meta, null, 352);
    const done = vi.fn();
    a.onComplete = done;
    a.play("death", 0, { then: "idle" });
    expect(a.currentAnimation).toBe("death");
    a.update(100);
    expect(done).not.toHaveBeenCalled();
    a.update(400); // past the 300 ms death animation
    expect(done).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledWith("death");
    expect(a.currentAnimation).toBe("idle");
  });

  it("falls back to idle for an unknown animation", () => {
    const a = new SpriteAnimator(meta, null, 352);
    a.play("nonexistent", 0);
    expect(a.currentAnimation).toBe("idle");
  });

  it("does not restart an already-playing animation unless asked", () => {
    const a = new SpriteAnimator(meta, null, 352);
    a.play("crawl", 0);
    a.play("crawl", 500); // same anim, should not reset the clock
    expect(a.update(500).index).toBe(meta.animations.crawl.frames[(Math.floor((500 / 1000) * 12)) % 4]);
  });

  it("computes frame source rectangles across sheet columns", () => {
    const a = new SpriteAnimator(meta, null, 128); // 4 columns
    expect(a.frameRect(0)).toEqual({ sx: 0, sy: 0, sw: 32, sh: 32 });
    expect(a.frameRect(5)).toEqual({ sx: 32, sy: 32, sw: 32, sh: 32 });
  });
});
