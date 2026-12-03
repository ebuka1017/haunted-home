import { useEffect, useRef, useState } from "react";
import { Check, Crosshair, Droplets, Flame, Footprints, Lock, Zap } from "lucide-react";
import { Button, Card, Notice, PageHeader } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useApp } from "@/stores/app";
import type { WeaponDef } from "@/types";

const ICONS: Record<string, typeof Zap> = { crosshair: Crosshair, footprints: Footprints, zap: Zap, flame: Flame, droplets: Droplets };

/** Capture a key combo into Tauri's accelerator spelling. */
function comboFromEvent(e: React.KeyboardEvent): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Control");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");
  const k = e.key;
  if (["Control", "Alt", "Shift", "Meta", "OS"].includes(k)) return null;
  let key = k.length === 1 ? k.toUpperCase() : k;
  if (/^[a-z]$/i.test(k)) key = `Key${k.toUpperCase()}`;
  else if (/^[0-9]$/.test(k)) key = `Digit${k}`;
  else if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") key = k;
  if (mods.length === 0) return null;
  return [...mods, key].join("+");
}

function ShortcutInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [capturing, setCapturing] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const pretty = value.replace("CommandOrControl", "Ctrl").replace(/\+/g, " + ");
  return (
    <button
      ref={ref}
      onClick={() => setCapturing(true)}
      onBlur={() => setCapturing(false)}
      onKeyDown={(e) => {
        if (!capturing) return;
        e.preventDefault();
        if (e.key === "Escape") {
          setCapturing(false);
          return;
        }
        const combo = comboFromEvent(e);
        if (combo) {
          onCommit(combo);
          setCapturing(false);
          ref.current?.blur();
        }
      }}
      className={`rounded-lg border px-3 py-1.5 text-sm ${capturing ? "border-pumpkin text-pumpkin" : "border-neutral-700 text-neutral-200 hover:bg-neutral-800"}`}
    >
      {capturing ? "Press a combination…" : pretty}
    </button>
  );
}

export default function Arsenal() {
  const { settings, status, patch } = useApp();
  const [weapons, setWeapons] = useState<WeaponDef[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const lifetime = status?.lifetimeKills ?? 0;

  useEffect(() => void api.getWeapons().then(setWeapons).catch(() => undefined), []);

  const choose = async (w: WeaponDef) => {
    setNote(null);
    const ok = await patch({ activeWeaponId: w.id });
    if (!ok) setNote("Could not switch weapon.");
  };

  const setShortcut = async (killShortcut: string) => {
    setNote(null);
    try {
      await api.updateSettings({ killShortcut });
    } catch (e) {
      setNote(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Arsenal" subtitle="Pick your weapon and set the kill shortcut." art="skull" />
      {note && (
        <div className="mb-4">
          <Notice tone="warn">{note}</Notice>
        </div>
      )}

      <Card title="Kill shortcut" className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <ShortcutInput value={settings?.killShortcut ?? "CommandOrControl+Shift+K"} onCommit={setShortcut} />
          <p className="text-sm text-neutral-500">
            Aim with your mouse, then press this from any app. {status && !status.shortcutRegistered && <span className="text-amber-300">Windows refused this combination — pick another.</span>}
          </p>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {weapons.map((w) => {
          const Icon = ICONS[w.icon] ?? Crosshair;
          const active = settings?.activeWeaponId === w.id;
          const locked = w.unlockKills > lifetime;
          return (
            <Card key={w.id} className={active ? "ring-1 ring-pumpkin" : ""}>
              <div className="flex items-start gap-4">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${active ? "bg-pumpkin text-black" : "bg-neutral-800 text-neutral-300"}`}>
                  {locked ? <Lock className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">{w.name}</h3>
                    {w.targetCategories.length > 0 && <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[11px] capitalize text-neutral-400">{w.targetCategories.join(", ")} only</span>}
                  </div>
                  <p className="mt-1 text-sm text-neutral-400">{w.description}</p>
                  <div className="mt-3">
                    {locked ? (
                      <span className="text-sm text-amber-300/90">Unlocks at {w.unlockKills} lifetime kills ({w.unlockKills - lifetime} to go).</span>
                    ) : active ? (
                      <span className="inline-flex items-center gap-1 text-sm text-pumpkin">
                        <Check className="h-4 w-4" /> Equipped
                      </span>
                    ) : (
                      <Button variant="ghost" onClick={() => void choose(w)}>
                        Equip
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
