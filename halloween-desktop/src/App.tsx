import { useEffect } from "react";
import { Activity, Ghost, Hammer, LayoutDashboard, Monitor, Settings as SettingsIcon, Swords, X } from "lucide-react";
import { Art } from "./components/art";
import Consent from "./app/Consent";
import Dashboard from "./app/dashboard/Dashboard";
import Desktop from "./app/desktop/Desktop";
import Creatures from "./app/creatures/Creatures";
import Arsenal from "./app/arsenal/Arsenal";
import Statistics from "./app/statistics/Statistics";
import Workshop from "./app/workshop/Workshop";
import Settings from "./app/settings/Settings";
import ThemeMusic, { HAS_THEME_TRACKS } from "./components/ThemeMusic";
import { useApp, type Page } from "./stores/app";

const NAV: { page: Page; label: string; icon: typeof Ghost }[] = [
  { page: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { page: "desktop", label: "Desktop", icon: Monitor },
  { page: "creatures", label: "Creatures", icon: Ghost },
  { page: "arsenal", label: "Arsenal", icon: Swords },
  { page: "statistics", label: "Statistics", icon: Activity },
  { page: "workshop", label: "Workshop", icon: Hammer },
  { page: "settings", label: "Settings", icon: SettingsIcon },
];

const PAGES: Record<Page, () => JSX.Element | null> = {
  dashboard: Dashboard,
  desktop: Desktop,
  creatures: Creatures,
  arsenal: Arsenal,
  statistics: Statistics,
  workshop: Workshop,
  settings: Settings,
};

export default function App() {
  const { ready, settings, page, setPage, init, error, clearError } = useApp();

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void init().then((fn) => (cleanup = fn));
    return () => cleanup?.();
  }, [init]);

  if (!ready || !settings) {
    return <div className="app-bg flex min-h-screen items-center justify-center text-neutral-400">Summoning…</div>;
  }
  if (!settings.acceptedIntrusive) {
    return <Consent />;
  }

  const Current = PAGES[page];

  return (
    <div className="app-bg flex h-screen text-neutral-100">
      <nav className="flex w-56 shrink-0 flex-col border-r border-line bg-black/20 p-3">
        <div className="mb-7 flex items-center gap-2.5 px-2 pt-1">
          <Art name="pumpkin" size={36} alt="" className="drop-shadow-[0_3px_8px_rgba(234,88,12,0.35)]" />
          <span className="font-display text-lg font-bold leading-tight text-bone">
            Halloween
            <br />
            Desktop
          </span>
        </div>
        {NAV.map(({ page: p, label, icon: Icon }) => {
          const active = page === p;
          return (
            <button
              key={p}
              onClick={() => setPage(p)}
              aria-current={active ? "page" : undefined}
              className={`group relative mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
                active ? "bg-panel2 text-white" : "text-neutral-300 hover:bg-panel hover:text-white"
              }`}
            >
              {active && <span className="absolute left-0 top-1.5 h-[calc(100%-0.75rem)] w-0.5 rounded-full bg-pumpkin" />}
              <Icon className={`h-4 w-4 ${active ? "text-ember" : "text-neutral-500 group-hover:text-neutral-300"}`} />
              {label}
            </button>
          );
        })}
        <div className="mt-auto px-2 text-[11px] leading-relaxed text-neutral-500">Runs in the tray. Closing this window keeps the haunting going.</div>
      </nav>

      <main className="flex-1 overflow-y-auto">
        {HAS_THEME_TRACKS && (
          <div className="sticky top-0 z-20 flex justify-end border-b border-line/60 bg-hex/75 px-6 py-2 backdrop-blur">
            <ThemeMusic />
          </div>
        )}
        <div className="p-6">
          {error && (
            <div className="mb-4 flex items-start justify-between gap-4 rounded-lg border border-blood/70 bg-red-950/60 px-4 py-2.5 text-sm text-red-100">
              <span>{error}</span>
              <button onClick={clearError} aria-label="Dismiss" className="rounded text-red-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <Current />
        </div>
      </main>
    </div>
  );
}
