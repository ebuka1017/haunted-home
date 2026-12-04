import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Music, Pause, Play, SkipForward } from "lucide-react";
import { useApp } from "@/stores/app";

// Every audio file in src/assets/music is bundled and becomes a theme song.
const files = import.meta.glob("../assets/music/*.{mp3,ogg,m4a,wav,MP3,OGG,M4A,WAV}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

function titleFrom(path: string): string {
  const base = path.split("/").pop()!.replace(/\.[^.]+$/, "");
  return base.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const TRACKS = Object.entries(files)
  .map(([path, url]) => ({ url, title: titleFrom(path) }))
  .sort((a, b) => a.title.localeCompare(b.title));

export const HAS_THEME_TRACKS = TRACKS.length > 0;

// The automatic start on open happens once per launch, not on every re-mount. Set when audio
// actually starts, so an aborted attempt (React dev double-mount) still gets its turn.
let autoplayed = false;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Theme-song player for the top bar. It plays a random track when the app opens (if
 * "Theme song on open" is on), can be paused, resumed and skipped, and pauses itself while
 * the dashboard is minimized or hidden to the tray, resuming when the dashboard is back.
 */
export default function ThemeMusic() {
  const { settings } = useApp();
  const audio = useRef<HTMLAudioElement | null>(null);
  const wantPlay = useRef(false); // the user wants music
  const windowUp = useRef(true); // the dashboard is visible and not minimized
  const disarmGesture = useRef<() => void>(() => undefined);
  const [index, setIndex] = useState(() => Math.floor(Math.random() * Math.max(1, TRACKS.length)));
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);

  const autoplay = !!settings?.themeMusic;
  const volume = settings?.themeMusicVolume ?? 0.7;

  /** Make playback match intent and window state. */
  const sync = useCallback(() => {
    const el = audio.current;
    if (!el) return;
    if (wantPlay.current && windowUp.current) {
      if (!el.paused) return;
      el.play().catch(() => {
        // Autoplay was refused: start on the next click or key press instead. Clicks on the
        // player itself are left to its own buttons, so pressing Play doesn't start-then-pause.
        disarmGesture.current();
        const onGesture = (e: Event) => {
          if (e.target instanceof Element && e.target.closest("[data-theme-player]")) return;
          disarmGesture.current();
          sync();
        };
        window.addEventListener("pointerdown", onGesture);
        window.addEventListener("keydown", onGesture);
        disarmGesture.current = () => {
          window.removeEventListener("pointerdown", onGesture);
          window.removeEventListener("keydown", onGesture);
          disarmGesture.current = () => undefined;
        };
      });
    } else if (!el.paused) {
      el.pause();
    }
  }, []);

  // One audio element for the life of the dashboard.
  useEffect(() => {
    if (!HAS_THEME_TRACKS) return;
    const el = new Audio(TRACKS[index].url);
    el.preload = "auto";
    el.volume = clamp(volume);
    el.onplay = () => {
      setPlaying(true);
      setStarted(true);
    };
    el.onplaying = () => {
      autoplayed = true;
    };
    el.onpause = () => setPlaying(false);
    // Playlist on repeat: when a track ends, roll to the next and keep playing.
    el.onended = () => {
      setIndex((i) => {
        const nextI = TRACKS.length ? (i + 1) % TRACKS.length : 0;
        el.src = TRACKS[nextI].url;
        el.currentTime = 0;
        if (wantPlay.current && windowUp.current) void el.play().catch(() => undefined);
        return nextI;
      });
    };
    audio.current = el;
    return () => {
      disarmGesture.current();
      el.pause();
      el.src = "";
      audio.current = null;
    };
    // The element is created once; track changes set its source directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start automatically on open.
  useEffect(() => {
    if (!autoplay || autoplayed || !HAS_THEME_TRACKS) return;
    wantPlay.current = true;
    sync();
  }, [autoplay, sync]);

  // Turning "Theme song on open" off also stops the music that is playing.
  useEffect(() => {
    if (!autoplay && wantPlay.current) {
      wantPlay.current = false;
      sync();
    }
  }, [autoplay, sync]);

  useEffect(() => {
    if (audio.current) audio.current.volume = clamp(volume);
  }, [volume]);

  // Pause while the dashboard is minimized or hidden to the tray, resume when it's back.
  // The page's own visibility covers minimize/restore; Rust also tells us when it hides or
  // reopens the window (close-to-tray and "Open dashboard" from the tray).
  useEffect(() => {
    const setUp = (up: boolean) => {
      if (up !== windowUp.current) {
        windowUp.current = up;
        sync();
      }
    };
    const onVisibility = () => setUp(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    const unlisten = listen<boolean>("dashboard-visibility", (e) => setUp(e.payload));
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void unlisten.then((u) => u());
    };
  }, [sync]);

  if (!HAS_THEME_TRACKS) return null;
  const track = TRACKS[index];

  const toggle = () => {
    disarmGesture.current();
    if (playing) {
      wantPlay.current = false;
    } else {
      wantPlay.current = true;
      windowUp.current = true; // the user just clicked, so the window is up
    }
    sync();
  };

  const next = () => {
    const el = audio.current;
    if (!el || TRACKS.length < 2) return;
    disarmGesture.current();
    const i = (index + 1) % TRACKS.length;
    setIndex(i);
    el.src = TRACKS[i].url;
    el.currentTime = 0;
    wantPlay.current = true;
    windowUp.current = true;
    sync();
  };

  const statusText = playing ? "Now playing" : started ? "Paused" : "Theme song";
  const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-hex";

  return (
    <div data-theme-player role="group" aria-label="Theme song" className="flex items-center gap-2.5 rounded-full border border-line bg-panel/80 py-1 pl-1 pr-2 shadow-panel">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
        className={`flex h-8 w-8 items-center justify-center rounded-full bg-pumpkin text-black transition hover:bg-ember active:scale-95 ${ring}`}
      >
        {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 translate-x-px" fill="currentColor" />}
      </button>
      <Music aria-hidden className={`h-3.5 w-3.5 text-ember ${playing ? "motion-safe:animate-pulse" : ""}`} />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-xs font-semibold text-neutral-100">{track.title}</div>
        <div className="text-[11px] text-neutral-400" aria-live="polite">
          {statusText}
        </div>
      </div>
      {TRACKS.length > 1 && (
        <button type="button" onClick={next} aria-label="Next theme song" title="Next song" className={`rounded-full p-1.5 text-neutral-300 transition hover:bg-panel2 hover:text-white ${ring}`}>
          <SkipForward className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
