import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import ShortcutRecorder from "@/components/ShortcutRecorder";
import { Button, Card, Notice, PageHeader, Toggle } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useApp } from "@/stores/app";

export default function Settings() {
  const { settings, status, patch, setConsent } = useApp();
  const [note, setNote] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!settings) return null;

  const save = async (p: Parameters<typeof patch>[0]) => {
    setNote(null);
    const ok = await patch(p);
    if (!ok) setNote("That change was rejected.");
  };

  const reset = async () => {
    setNote(null);
    try {
      await api.resetStatistics();
      setConfirmReset(false);
      setNote("Statistics cleared.");
    } catch (e) {
      setNote(errorMessage(e));
    } finally {
      setTimeout(() => setNote(null), 2500);
    }
  };

  const num = (v: string, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Audio, motion, startup and more." art="cobweb" />
      {note && (
        <div className="mb-4">
          <Notice>{note}</Notice>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Audio">
          <Toggle label="Sound effects" checked={settings.audio} onChange={(v) => void save({ audio: v })} />
          <div className="mt-2">
            <div className="mb-1 flex justify-between text-xs text-neutral-500">
              <span>Volume</span>
              <span>{Math.round(settings.audioVolume * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={settings.audioVolume} onChange={(e) => void save({ audioVolume: Number(e.target.value) })} className="w-full accent-orange-500" disabled={!settings.audio} />
          </div>
          <div className="mt-3 border-t border-neutral-800 pt-3">
            <Toggle label="Theme song on open" hint="Plays once when you launch the app" checked={settings.themeMusic} onChange={(v) => void save({ themeMusic: v })} />
            <div className="mt-2">
              <div className="mb-1 flex justify-between text-xs text-neutral-500">
                <span>Theme volume</span>
                <span>{Math.round(settings.themeMusicVolume * 100)}%</span>
              </div>
              <input type="range" min={0} max={1} step={0.05} value={settings.themeMusicVolume} onChange={(e) => void save({ themeMusicVolume: Number(e.target.value) })} className="w-full accent-orange-500" disabled={!settings.themeMusic} />
            </div>
          </div>
        </Card>

        <Card title="Accessibility & motion">
          <Toggle label="Reduced motion" hint="Suppresses screen shake and the most intense scares" checked={settings.reducedMotion} onChange={(v) => void save({ reducedMotion: v })} />
          <p className="mt-2 text-xs text-neutral-500">Nothing in the app ever flashes more than three times per second.</p>
        </Card>

        <Card title="Startup & window">
          <Toggle label="Launch at startup" checked={settings.autostart} onChange={(v) => void save({ autostart: v })} />
        </Card>

        <Card title="Quiet hours">
          <Toggle label="Rest during quiet hours" hint="The overlay sleeps during this window" checked={settings.quietHoursEnabled} onChange={(v) => void save({ quietHoursEnabled: v })} />
          <div className="mt-2 flex items-center gap-2 text-sm">
            <input type="time" value={settings.quietStart} onChange={(e) => void save({ quietStart: e.target.value })} disabled={!settings.quietHoursEnabled} className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1" />
            <span className="text-neutral-500">to</span>
            <input type="time" value={settings.quietEnd} onChange={(e) => void save({ quietEnd: e.target.value })} disabled={!settings.quietHoursEnabled} className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1" />
          </div>
        </Card>

        <Card title="Spawning">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Field label="Min interval (s)" value={settings.spawnMinIntervalSec} onCommit={(v) => void save({ spawnMinIntervalSec: num(v, 20) })} />
            <Field label="Max interval (s)" value={settings.spawnMaxIntervalSec} onCommit={(v) => void save({ spawnMaxIntervalSec: num(v, 90) })} />
            <Field label="On screen at once" value={settings.maxSimultaneous} onCommit={(v) => void save({ maxSimultaneous: num(v, 3) })} />
            <Field label="Event cooldown (s)" value={settings.randomEventCooldownSec} onCommit={(v) => void save({ randomEventCooldownSec: num(v, 60) })} />
          </div>
        </Card>

        <Card title="Progression">
          <Toggle label="Unlock weapons & creatures over time" hint="Off makes everything available immediately" checked={settings.progressionEnabled} onChange={(v) => void save({ progressionEnabled: v })} />
          <p className="mt-2 text-sm text-neutral-500">Lifetime kills: {status?.lifetimeKills ?? 0}</p>
        </Card>
      </div>

      <Card title="Shortcuts" className="mt-4">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="mb-1 text-sm font-medium text-neutral-100">Kill monsters</div>
            <p className="mb-3 text-xs text-neutral-400">Fires your weapon at the creature under the mouse.</p>
            <ShortcutRecorder value={settings.killShortcut} onSave={async (spec) => void (await api.updateSettings({ killShortcut: spec }))} />
            {status && !status.shortcutRegistered && <p className="mt-2 text-xs text-amber-300">Windows didn't accept this shortcut. Pick a different one.</p>}
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-neutral-100">Panic key</div>
            <p className="mb-3 text-xs text-neutral-400">Instantly pauses and hides everything. Press again to resume.</p>
            <ShortcutRecorder value={settings.panicShortcut} allowOff onSave={async (spec) => void (await api.updateSettings({ panicShortcut: spec }))} />
            {status && settings.panicShortcut && !status.panicRegistered && <p className="mt-2 text-xs text-amber-300">Windows didn't accept this shortcut. Pick a different one.</p>}
          </div>
        </div>
      </Card>

      <Card title="Consent" className="mt-4">
        <p className="mb-3 text-sm text-neutral-400">The overlay and the global kill shortcut are active. You can withdraw this, which removes the overlay and unregisters the shortcuts.</p>
        <Button variant="ghost" onClick={() => void setConsent(false, false)}>
          Withdraw consent & stop the overlay
        </Button>
      </Card>

      <Card title="Danger zone" className="mt-4 border-red-900/60">
        {confirmReset ? (
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 text-sm text-red-300">
              <AlertTriangle className="h-4 w-4" /> Delete all kills, shots and encounters? This cannot be undone.
            </span>
            <Button variant="danger" onClick={() => void reset()}>
              Yes, reset
            </Button>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            Reset all statistics
          </Button>
        )}
      </Card>
    </>
  );
}

function Field({ label, value, onCommit }: { label: string; value: number; onCommit: (v: string) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-neutral-400">{label}</span>
      <input
        type="number"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => onCommit(v)}
        onKeyDown={(e) => e.key === "Enter" && onCommit(v)}
        className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
      />
    </label>
  );
}
