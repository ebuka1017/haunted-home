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
import ThemeMusic from "./components/ThemeMusic";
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
    return <div className="flex min-h-screen items-center justify-center bg-hex text-neutral-500">Summoning…</div>;
  }
  if (!settings.acceptedIntrusive) {
    return <Consent />;
  }

  const Current = PAGES[page];

  return (
    <div className="flex h-screen bg-hex text-neutral-100">
      <nav className="flex w-52 shrink-0 flex-col border-r border-neutral-800 bg-neutral-950/60 p-3">
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-1">
          <Art name="pumpkin" size={34} alt="" />
          <span className="text-lg font-bold leading-tight">
            <span className="text-pumpkin">Halloween</span>
            <br />
            Desktop
          </span>
        </div>
        {NAV.map(({ page: p, label, icon: Icon }) => (
          <button
            key={p}
            onClick={() => setPage(p)}
            className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${page === p ? "bg-neutral-800 text-white" : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200"}`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
        <div className="mt-auto px-2 text-[11px] leading-relaxed text-neutral-600">Runs in the tray. Closing this window keeps the haunting going.</div>
      </nav>

      <main className="flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-4 flex items-start justify-between gap-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-2 text-sm text-red-200">
            <span>{error}</span>
            <button onClick={clearError} aria-label="Dismiss" className="text-red-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <Current />
      </main>
      <ThemeMusic />
    </div>
  );
}
