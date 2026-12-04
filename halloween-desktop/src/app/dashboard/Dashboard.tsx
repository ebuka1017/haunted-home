import { useEffect, useState } from "react";
import { Pause, Play, Skull, Sparkles, Zap } from "lucide-react";
import { Art } from "@/components/art";
import { Keycaps } from "@/components/ShortcutRecorder";
import { Button, Card, Notice, PageHeader, Segmented, Stat } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useApp } from "@/stores/app";
import type { Challenge, Intensity, KillEvent, StatsSummary } from "@/types";

function statusLine(s: ReturnType<typeof useApp.getState>["status"]): { text: string; tone: "info" | "warn" } {
  if (!s) return { text: "Starting…", tone: "info" };
  if (s.suspendReason) return { text: s.suspendReason, tone: "warn" };
  return { text: `Haunting your desktop across ${s.displayCount} display${s.displayCount === 1 ? "" : "s"}.`, tone: "info" };
}

export default function Dashboard() {
  const { status, settings, setPaused, patch, refreshStatus, setPage } = useApp();
  const [stats, setStats] = useState<StatsSummary | null>(null);
  const [recent, setRecent] = useState<KillEvent[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startNote, setStartNote] = useState<string | null>(null);

  const reload = () => {
    void api.getStats().then(setStats).catch(() => undefined);
    void api.getRecentKills(6).then(setRecent).catch(() => undefined);
    void api.getChallenges().then(setChallenges).catch(() => undefined);
  };
  useEffect(() => {
    reload();
    const t = window.setInterval(reload, 4000);
    return () => window.clearInterval(t);
  }, []);

  const scare = async () => {
    setBusy(true);
    setNote(null);
    try {
      await api.triggerScare();
      setNote("Boo! 👻");
    } catch (e) {
      setNote(errorMessage(e));
    } finally {
      setBusy(false);
      setTimeout(() => setNote(null), 2500);
      void refreshStatus();
    }
  };

  const start = async () => {
    setStarting(true);
    setStartNote(null);
    try {
      const r = await api.startHaunting();
      if (!r.started) setStartNote(r.reason ?? "The haunting couldn't start.");
    } catch (e) {
      setStartNote(errorMessage(e));
    } finally {
      setStarting(false);
      void refreshStatus();
    }
  };

  const line = statusLine(status);
  const intensity = settings?.intensity ?? "low";
  const running = !!status && !status.paused && !!settings?.overlayEnabled;
  const onScreen = status?.activeCreatureCount ?? 0;

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Your haunting at a glance." art="candy-corn" />

      <section aria-labelledby="start-title" className="relative mb-5 overflow-hidden rounded-2xl border border-pumpkin/40 bg-gradient-to-br from-pumpkin/15 via-panel to-panel p-5 shadow-panel">
        <div className="flex flex-wrap items-center gap-5">
          <Art name={running ? "ghost" : "pumpkin"} size={76} alt="" className="shrink-0 drop-shadow-[0_6px_16px_rgba(234,88,12,0.35)]" />
          <div className="min-w-[16rem] flex-1">
            <h2 id="start-title" className="font-display text-2xl font-bold text-bone">
              {running ? "The haunting is on" : "Ready to haunt your desktop?"}
            </h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-neutral-300">
              {running
                ? `${onScreen} creature${onScreen === 1 ? "" : "s"} on screen. Minimize this window and get on with your day.`
                : "Press Start and this window gets out of the way. Creatures will wander across your screen while you work."}{" "}
              {settings?.targeting === "precise" ? "To kill one, point at it and press " : "To kill the nearest one, just press "}
              <Keycaps spec={settings?.killShortcut ?? ""} size="sm" />.
            </p>
          </div>
          <Button onClick={() => void start()} disabled={starting} className="px-5 py-2.5 text-base">
            <Play className="h-5 w-5" fill="currentColor" />
            {starting ? "Starting…" : running ? "Minimize & keep haunting" : "Start"}
          </Button>
        </div>
        {startNote && (
          <div className="mt-4">
            <Notice tone="warn">{startNote}</Notice>
          </div>
        )}
        {status && !status.shortcutRegistered && (
          <div className="mt-4">
            <Notice tone="warn">
              Your kill shortcut isn't working — Windows or another app has claimed it. Pick a new one in{" "}
              <button onClick={() => setPage("arsenal")} className="font-semibold text-ember underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember">
                Arsenal
              </button>
              .
            </Notice>
          </div>
        )}
      </section>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Killed today" value={stats?.today ?? "—"} />
        <Stat label="This week" value={stats?.thisWeek ?? "—"} />
        <Stat label="On screen now" value={status?.activeCreatureCount ?? "—"} />
        <Stat label="Lifetime" value={stats?.lifetime ?? "—"} sub={stats?.mostKilled ? `Favourite prey: ${stats.mostKilled.name}` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Game status" className="lg:col-span-2">
          <Notice tone={line.tone}>{line.text}</Notice>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {status?.paused ? (
              <Button variant="ghost" onClick={() => void setPaused(false)}>
                <Play className="h-4 w-4" /> Resume
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => void setPaused(true)}>
                <Pause className="h-4 w-4" /> Pause
              </Button>
            )}
            <Button variant="ghost" onClick={scare} disabled={busy}>
              <Sparkles className="h-4 w-4" /> Scare me now
            </Button>
            {note && <span className="text-sm text-neutral-400">{note}</span>}
          </div>
          <div className="mt-4">
            <div className="mb-1.5 text-xs font-medium text-neutral-400">Intensity</div>
            <Segmented<Intensity>
              value={intensity}
              onChange={(v) => void patch({ intensity: v })}
              options={[
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
              ]}
            />
          </div>
        </Card>

        <Card title="Today's challenges">
          {challenges.length === 0 ? (
            <p className="text-sm text-neutral-500">No challenges yet. Check back after your first hunt.</p>
          ) : (
            <ul className="space-y-3">
              {challenges.map((c) => (
                <li key={c.id}>
                  <div className="flex items-center justify-between text-sm">
                    <span className={c.done ? "text-emerald-400" : "text-neutral-200"}>
                      {c.done ? "✓ " : ""}
                      {c.title}
                    </span>
                    <span className="text-neutral-500">
                      {c.progress}/{c.target}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-neutral-800">
                    <div className={`h-full rounded ${c.done ? "bg-emerald-500" : "bg-pumpkin"}`} style={{ width: `${Math.min(100, (c.progress / c.target) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent eliminations" className="mt-4">
        {recent.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <Art name="ghost" size={84} alt="" />
            <p className="text-sm text-neutral-500">
              No kills yet. Aim at a creature and press{" "}
              <kbd className="rounded bg-neutral-800 px-1.5 py-0.5 text-xs text-bone">{(status?.shortcut ?? "").replace("CommandOrControl", "Ctrl")}</kbd>.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-800">
            {recent.map((k) => (
              <li key={k.id} className="flex items-center justify-between py-2 text-sm">
                <span className="flex items-center gap-2">
                  <Skull className="h-4 w-4 text-neutral-500" />
                  {k.creatureName || k.creatureId}
                </span>
                <span className="flex items-center gap-2 text-neutral-500">
                  <Zap className="h-3.5 w-3.5" />
                  {k.weaponId}
                  <time className="tabular-nums">{new Date(k.killedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
