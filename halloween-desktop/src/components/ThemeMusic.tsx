import { useEffect, useRef, useState } from "react";
import { Music, X } from "lucide-react";
import { useApp } from "@/stores/app";

// Any audio file dropped into src/assets/music is bundled and becomes an opening theme.
const trackUrls = Object.values(
  import.meta.glob("../assets/music/*.{mp3,ogg,m4a,wav,MP3,OGG,M4A,WAV}", { eager: true, query: "?url", import: "default" }) as Record<string, string>,
);

// Module-level guard so the theme starts once per app launch, not on every dashboard re-mount.
let startedThisLaunch = false;

/**
 * Plays one random theme song when the app is first opened. It pauses whenever the window is
 * minimized or hidden to the tray (Page Visibility) and resumes when the dashboard is visible
 * again — so music only plays while you are actually looking at the app. Browsers block audio
 * until a user gesture, so if autoplay is refused it starts on the first click or key press.
 */
export default function ThemeMusic() {
  const { settings } = useApp();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const intendRef = useRef(false); // the theme should be playing (not ended, not stopped)
  const [playing, setPlaying] = useState(false);

  const enabled = !!settings?.themeMusic;
  const volume = settings?.themeMusicVolume ?? 0.7;

  useEffect(() => {
    if (!enabled || trackUrls.length === 0 || startedThisLaunch) return;
    startedThisLaunch = true;

    const el = new Audio(trackUrls[Math.floor(Math.random() * trackUrls.length)]);
    el.volume = Math.min(1, Math.max(0, volume));
    el.onended = () => {
      intendRef.current = false;
      setPlaying(false);
    };
    audioRef.current = el;
    intendRef.current = true;

    // Only resume/play while the window is actually visible.
    const tryPlay = () => {
      if (!intendRef.current || document.visibilityState !== "visible") return;
      el.play().then(
        () => setPlaying(true),
        () => {
          const onGesture = () => {
            cleanupGesture();
            tryPlay();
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
    let cleanupGesture = () => {};

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        el.pause();
        setPlaying(false);
      } else if (intendRef.current) {
        tryPlay();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    // Tauri hides (not minimizes) the window on close-to-tray; blur is a reliable extra signal.
    window.addEventListener("blur", () => el.pause());

    tryPlay();

    return () => {
      cleanupGesture();
      document.removeEventListener("visibilitychange", onVisibility);
      el.pause();
      el.src = "";
      audioRef.current = null;
    };
    // Runs once on mount; live setting changes are handled in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live-apply volume and the on/off switch.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = Math.min(1, Math.max(0, volume));
    if (!enabled) {
      intendRef.current = false;
      el.pause();
      setPlaying(false);
    }
  }, [enabled, volume]);

  const stop = () => {
    intendRef.current = false;
    audioRef.current?.pause();
    setPlaying(false);
  };

  if (!playing) return null;
  return (
    <button
      onClick={stop}
      title="Stop theme music"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900/90 px-3 py-1.5 text-xs text-neutral-300 shadow-lg backdrop-blur transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pumpkin"
    >
      <Music className="h-3.5 w-3.5 animate-pulse text-pumpkin" />
      Theme playing
      <X className="h-3.5 w-3.5" />
    </button>
  );
}
