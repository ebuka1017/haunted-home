import { useEffect, useRef } from "react";
import { SpriteAnimator } from "@/overlay/SpriteAnimator";
import { loadImage, metaFromDefinition, resolveSpriteUrl } from "@/overlay/sprites";
import type { CreatureDefinition } from "@/types";

/**
 * Animated preview of a creature using the same SpriteAnimator as the overlay. Plays the
 * named animation in a loop (non-looping ones such as `death` restart after a short pause).
 */
export default function SpritePreview({ def, animation, size = 112 }: { def: CreatureDefinition; animation: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let stopped = false;
    resolveSpriteUrl(def)
      .then((url) => (url ? loadImage(url) : Promise.reject(new Error("no sprite"))))
      .then((img) => {
        if (stopped) return;
        const anim = new SpriteAnimator(metaFromDefinition(def), img);
        let restartAt = 0;
        const start = performance.now();
        anim.play(animation, start);
        const tick = (t: number) => {
          if (stopped) return;
          if (anim.isFinished(t)) {
            if (!restartAt) restartAt = t + 700;
            else if (t >= restartAt) {
              anim.play(animation, t, { restart: true });
              restartAt = 0;
            }
          }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          anim.draw(ctx, t, canvas.width / 2, canvas.height / 2, canvas.width / def.frameWidth);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [def, animation]);

  return <canvas ref={ref} width={size} height={size} className="rounded-lg bg-neutral-950" style={{ width: size, height: size }} />;
}
