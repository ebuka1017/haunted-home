import { useEffect, useState } from "react";
import { Paintbrush, RotateCcw, Sparkles } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button, Card, Notice, PageHeader, Segmented, Toggle } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useApp } from "@/stores/app";
import type { EffectDefinition, Intensity } from "@/types";

interface Wallpaper {
  id: string;
  name: string;
}

export default function Desktop() {
  const { settings, status, patch, refreshStatus } = useApp();
  const [effects, setEffects] = useState<EffectDefinition[]>([]);
  const [wallpapers, setWallpapers] = useState<Wallpaper[]>([]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void api.getEffects().then(setEffects).catch(() => undefined);
    void invoke<Wallpaper[]>("list_wallpapers").then(setWallpapers).catch(() => undefined);
  }, []);

  if (!settings) return null;
  const effEnabled = (id: string) => settings.effectsEnabled[id] !== false;

  const toggleEffect = (id: string, on: boolean) => void patch({ effectsEnabled: { ...settings.effectsEnabled, [id]: on } });

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setNote(null);
    try {
      await fn();
      if (ok) setNote(ok);
      void refreshStatus();
    } catch (e) {
      setNote(errorMessage(e));
    } finally {
      if (ok) setTimeout(() => setNote(null), 2500);
    }
  };

  const groups: { key: EffectDefinition["group"]; title: string }[] = [
    { key: "blood", title: "Blood" },
    { key: "jumpscare", title: "Jump scares" },
    { key: "message", title: "Messages" },
    { key: "environmental", title: "Environmental" },
  ];

  return (
    <>
      <PageHeader title="Desktop" subtitle="Control the overlay, ambient effects and the optional reskin." art="haunted-house" />
      {note && (
        <div className="mb-4">
          <Notice>{note}</Notice>
        </div>
      )}

      {status && !status.overlayActive && status.suspendReason && (
        <div className="mb-4">
          <Notice tone="warn">
            <div className="flex items-center justify-between gap-4">
              <span>{status.suspendReason}</span>
              <Button variant="ghost" onClick={() => void run(() => api.restartOverlay(), "Overlay restarted.")}>
                <RotateCcw className="h-4 w-4" /> Restart overlay
              </Button>
            </div>
          </Notice>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Overlay">
          <Toggle label="Show the overlay" hint="Creatures and effects on your desktop" checked={settings.overlayEnabled} onChange={(v) => void patch({ overlayEnabled: v })} />
          <Toggle label="All monitors" hint="Off = primary display only" checked={settings.multiMonitor} onChange={(v) => void patch({ multiMonitor: v })} />
          <Toggle label="Hide during fullscreen apps" checked={settings.hideOnFullscreen} onChange={(v) => void patch({ hideOnFullscreen: v })} />
          <Toggle label="Keep out of screenshots & screen sharing" checked={settings.hideFromCapture} onChange={(v) => void patch({ hideFromCapture: v })} />
          <Toggle label="Window-aware creatures" hint="Spiders walk window title bars; Frankenstein strolls along window tops" checked={settings.windowAware} onChange={(v) => void patch({ windowAware: v })} />
          <div className="mt-3">
            <div className="mb-1 text-xs font-medium text-neutral-400">Intensity</div>
            <Segmented<Intensity>
              value={settings.intensity}
              onChange={(v) => void patch({ intensity: v })}
              options={[
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
              ]}
            />
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="ghost" onClick={() => void run(() => api.triggerScare(), "Boo! 👻")}>
              <Sparkles className="h-4 w-4" /> Scare me now
            </Button>
            <Button variant="ghost" onClick={() => void run(() => api.restartOverlay(), "Overlay restarted.")}>
              <RotateCcw className="h-4 w-4" /> Restart overlay
            </Button>
          </div>
        </Card>

        <Card title="Effects">
          {groups.map((g) => (
            <div key={g.key} className="mb-3 last:mb-0">
              <div className="mb-1 text-xs font-semibold text-neutral-400">{g.title}</div>
              {effects.filter((e) => e.group === g.key).map((e) => (
                <Toggle key={e.id} label={e.name} checked={effEnabled(e.id)} onChange={(v) => toggleEffect(e.id, v)} />
              ))}
            </div>
          ))}
        </Card>
      </div>

      <Card title="Pumpkin launcher" className="mt-4">
        <div className="flex flex-wrap items-start gap-6">
          <div className="min-w-[16rem] flex-1">
            <Toggle
              label="Show the pumpkins"
              hint="A group of pumpkins in a corner of your screen. Click them to open this dashboard, or drag them to another corner."
              checked={settings.cornerLauncher}
              onChange={(v) => void patch({ cornerLauncher: v })}
            />
          </div>
          <div>
            <div className="mb-1.5 text-xs font-medium text-neutral-400">Corner</div>
            <CornerPicker value={settings.launcherCorner} onChange={(c) => void patch({ launcherCorner: c })} disabled={!settings.cornerLauncher} />
          </div>
        </div>
      </Card>

      <Card title="Desktop reskin (Windows)" className="mt-4">
        <p className="mb-3 text-sm text-neutral-400">
          Repaint Windows itself in Halloween colours and set a spooky wallpaper. This changes system-wide settings, so it asks for separate permission and is fully reversible — use{" "}
          <b className="text-neutral-200">Restore my desktop</b> (here or in the tray) at any time.
        </p>

        {!settings.acceptedInvasive ? (
          <ConsentRow onAccept={() => void run(() => api.setConsent(true, true))} />
        ) : (
          <>
            <Toggle label="Enable reskin" checked={settings.reskinEnabled} onChange={(v) => void patch({ reskinEnabled: v })} />
            <Toggle label="Halloween system colours" hint="Recolours window frames, menus and highlights" checked={settings.reskinSystemColors} onChange={(v) => void patch({ reskinSystemColors: v })} disabled={!settings.reskinEnabled} />
            <Toggle label="Halloween wallpaper" checked={settings.reskinWallpaper} onChange={(v) => void patch({ reskinWallpaper: v })} disabled={!settings.reskinEnabled} />
            {settings.reskinWallpaper && (
              <div className="mt-2 flex flex-wrap gap-2">
                {wallpapers.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => void patch({ wallpaperId: w.id })}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${settings.wallpaperId === w.id ? "border-pumpkin text-pumpkin" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"}`}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => void run(() => invoke("apply_appearance"), "Applied. Spooky!")} disabled={!settings.reskinEnabled}>
                <Paintbrush className="h-4 w-4" /> Apply reskin
              </Button>
              <Button variant="ghost" onClick={() => void run(() => invoke("restore_appearance"), "Desktop restored.")}>
                <RotateCcw className="h-4 w-4" /> Restore my desktop
              </Button>
              <Button variant="ghost" onClick={() => void run(() => api.setConsent(true, false), "Reskin permission withdrawn.")}>
                Withdraw permission
              </Button>
            </div>
            {status?.appearanceActive && <p className="mt-2 text-xs text-amber-300">A reskin is currently applied.</p>}
          </>
        )}
      </Card>
    </>
  );
}

const CORNERS = [
  { value: 0, label: "Top left", pos: "left-1.5 top-1.5" },
  { value: 1, label: "Top right", pos: "right-1.5 top-1.5" },
  { value: 2, label: "Bottom left", pos: "bottom-1.5 left-1.5" },
  { value: 3, label: "Bottom right", pos: "bottom-1.5 right-1.5" },
];

/** A miniature screen with one button per corner. */
function CornerPicker({ value, onChange, disabled }: { value: number; onChange: (corner: number) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Launcher corner" className={`relative h-20 w-32 rounded-lg border border-line bg-panel2/50 ${disabled ? "opacity-50" : ""}`}>
      {CORNERS.map((c) => {
        const active = c.value === value;
        return (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={c.label}
            title={c.label}
            disabled={disabled}
            onClick={() => onChange(c.value)}
            className={`absolute ${c.pos} h-6 w-6 rounded-md border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
              active ? "border-pumpkin bg-pumpkin" : "border-line bg-panel hover:border-neutral-500"
            }`}
          />
        );
      })}
    </div>
  );
}

function ConsentRow({ onAccept }: { onAccept: () => void }) {
  const [agree, setAgree] = useState(false);
  return (
    <div className="rounded-lg border border-amber-800 bg-amber-950/30 p-3">
      <label className="flex items-start gap-3 text-sm text-amber-100">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-orange-500" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        I understand this changes Windows system settings (colours and wallpaper) and that I can restore them at any time.
      </label>
      <div className="mt-3">
        <Button disabled={!agree} onClick={onAccept}>
          Allow desktop reskin
        </Button>
      </div>
    </div>
  );
}
