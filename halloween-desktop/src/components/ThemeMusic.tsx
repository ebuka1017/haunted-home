import { useEffect, useRef, useState } from "react";
import { Music, X } from "lucide-react";
import { useApp } from "@/stores/app";

// Any audio file dropped into src/assets/music is bundled and becomes an opening theme.
const tracks = Object.values(
  import.meta.glob("../assets/music/*.{mp3,ogg,m4a,wav,MP3,OGG,M4A,WAV}", { eager: true, query: "?url", import: "default" }) as Record<string, string>,
);

// Module-level guard so the theme plays once per app launch, not on every dashboard re-mount.
let playedThisLaunch = false;

/**
 * Plays one random theme song when the app is first opened. Browsers block audio until a
 * user gesture, so if autoplay is refused we start on the first click or key press. A small
 * "now playing" chip lets the user stop it.
 */
export default function ThemeMusic() {
  const { settings } = useApp();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  const enabled = !!settings?.themeMusic;
  const volume = settings?.themeMusicVolume ?? 0.7;

  useEffect(() => {
    if (!enabled || tracks.length === 0 || playedThisLaunch) return;
    playedThisLaunch = true;

    const el = new Audio(tracks[Math.floor(Math.random() * tracks.length)]);
    el.volume = Math.min(1, Math.max(0, volume));
    el.onended = () => setPlaying(false);
    audioRef.current = el;

    let cleanupGesture: (() => void) | undefined;
    const start = () => {
      el.play().then(
        () => setPlaying(true),
        () => {
          // Autoplay blocked: wait for the first user gesture, then try once more.
          const onGesture = () => {
            el.play().then(() => setPlaying(true)).catch(() => undefined);
            cleanupGesture?.();
          };
          window.addEventListener("pointerdown", onGesture, { once: true });
          window.addEventListener("keydown", onGesture, { once: true });
          cleanupGesture = () => {
            window.removeEventListener("pointerdown", onGesture);
            window.removeEventListener("keydown", onGesture);
          };
        },
      );
    };
    start();

    return () => {
      cleanupGesture?.();
      el.pause();
      el.src = "";
      audioRef.current = null;
    };
    // Intentionally run once on mount; settings changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live-apply volume and an off-switch while a track is playing.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.min(1, Math.max(0, volume));
    if (!enabled && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
    }
  }, [enabled, volume]);

  const stop = () => {
    audioRef.current?.pause();
    setPlaying(false);
  };

  if (!playing) return null;
  return (
    <button
      onClick={stop}
      title="Stop theme music"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900/90 px-3 py-1.5 text-xs text-neutral-300 shadow-lg backdrop-blur hover:text-white"
    >
      <Music className="h-3.5 w-3.5 animate-pulse text-pumpkin" />
      Theme playing
      <X className="h-3.5 w-3.5" />
    </button>
  );
}
