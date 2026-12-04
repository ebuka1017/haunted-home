import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import { api } from "@/services/api";
import type { GameSnapshot, ShotEvent, WeaponDef } from "@/types";
import { AudioEngine, type SoundName } from "./audio";
import { CanvasRenderer } from "./CanvasRenderer";

const EFFECT_SOUND: Record<string, SoundName> = {
  face: "sting",
  ghost_rush: "sting",
  creature_lunge: "sting",
  hand_reach: "whoosh",
  spider_drop: "whoosh",
  bats: "flutter",
  graveyard: "whoosh",
  blood_splash: "drip",
  screen_shake: "thud",
};

/**
 * One overlay window per monitor. Transparent and click-through (set natively in Rust).
 * It renders what the Rust runtime sends and does nothing while nothing is on screen:
 * the animation frame loop stops and restarts on demand.
 */
export default function Overlay({ displayId }: { displayId: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const canvas = canvasRef.current;
    if (!canvas) return;
    const debug = new URLSearchParams(window.location.search).get("debug") === "1";
    const renderer = new CanvasRenderer(canvas, displayId, debug);
    // The overlay listens only to events addressed to its own window (emit_to), so no
    // per-event display filtering is needed here.
    const audio = new AudioEngine();
    let weapons: WeaponDef[] = [];
    let raf = 0;
    let disposed = false;
    const unlisten: UnlistenFn[] = [];

    const loop = (t: number) => {
      raf = 0;
      if (disposed) return;
      if (renderer.frame(t)) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(loop);
    };

    renderer.onEffectStart = (e) => {
      const s = EFFECT_SOUND[e.kind];
      if (s) audio.play(s);
    };

    const onResize = () => {
      renderer.resize();
      kick();
    };
    window.addEventListener("resize", onResize);

    (async () => {
      const [defs, settings, w] = await Promise.all([api.getCreatures(), api.getSettings(), api.getWeapons()]);
      weapons = w;
      audio.configure(settings.audio, settings.audioVolume);
      await renderer.setDefinitions(defs);
      if (disposed) return;
      const subs = await Promise.all([
        listen<GameSnapshot>("game-snapshot", (e) => {
          renderer.onSnapshot(e.payload, performance.now());
          kick();
        }),
        listen<ShotEvent>("shot", (e) => {
          const shot = e.payload;
          if (shot.displayId !== displayId) return;
          renderer.onShot(shot, performance.now());
          const weapon = weapons.find((x) => x.id === shot.weaponId);
          if (shot.outcome === "fizzle") audio.play("fizzle");
          else if (weapon) audio.play(weapon.sound as SoundName);
          if (shot.outcome === "kill" && shot.category !== "ghost") window.setTimeout(() => audio.play("death"), 90);
          kick();
        }),
        listen("creatures-changed", async () => void renderer.setDefinitions(await api.getCreatures())),
        listen<{ audio: boolean; audioVolume: number }>("settings-changed", (e) => audio.configure(e.payload.audio, e.payload.audioVolume)),
      ]);
      if (disposed) subs.forEach((u) => u());
      else unlisten.push(...subs);
    })().catch((e) => console.error("overlay init failed", e));

    return () => {
      disposed = true;
      window.removeEventListener("resize", onResize);
      if (raf) cancelAnimationFrame(raf);
      unlisten.forEach((u) => u());
    };
  }, [displayId]);

  return <canvas ref={canvasRef} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", display: "block", pointerEvents: "none" }} />;
}
