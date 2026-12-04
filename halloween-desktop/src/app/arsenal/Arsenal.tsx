import { useEffect, useState } from "react";
import { Check, Crosshair, Droplets, Flame, Footprints, Lock, Zap } from "lucide-react";
import KillMethodPicker from "@/components/KillMethodPicker";
import { Button, Card, Notice, PageHeader, Segmented } from "@/components/ui";
import { api } from "@/services/api";
import { useApp } from "@/stores/app";
import type { WeaponDef } from "@/types";

const ICONS: Record<string, typeof Zap> = { crosshair: Crosshair, footprints: Footprints, zap: Zap, flame: Flame, droplets: Droplets };

export default function Arsenal() {
  const { settings, status, patch, refreshStatus } = useApp();
  const [weapons, setWeapons] = useState<WeaponDef[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const lifetime = status?.lifetimeKills ?? 0;

  useEffect(() => void api.getWeapons().then(setWeapons).catch(() => undefined), []);

  const choose = async (w: WeaponDef) => {
    setNote(null);
    const ok = await patch({ activeWeaponId: w.id });
    if (!ok) setNote("Could not switch weapon.");
  };

  const saveShortcut = async (killShortcut: string) => {
    await api.updateSettings({ killShortcut });
    await refreshStatus();
  };

  return (
    <>
      <PageHeader title="Arsenal" subtitle="Choose how you kill monsters and what you kill them with." art="skull" />
      {note && (
        <div className="mb-4">
          <Notice tone="warn">{note}</Notice>
        </div>
      )}

      <Card title="How do you want to kill monsters?" className="mb-4">
        <div className="mb-4">
          <div className="mb-1.5 text-sm font-medium text-neutral-100">Aiming</div>
          <Segmented<"auto" | "precise">
            value={settings?.targeting ?? "auto"}
            onChange={(v) => void patch({ targeting: v })}
            options={[
              { value: "auto", label: "Auto-aim" },
              { value: "precise", label: "Precise" },
            ]}
          />
          <p className="mt-1.5 text-xs text-neutral-400">
            {(settings?.targeting ?? "auto") === "auto"
              ? "Just press the shortcut — your shot finds the nearest creature. No careful aiming."
              : "Point the mouse right at a creature, then press the shortcut."}
          </p>
        </div>
        <div className="mb-1.5 text-sm font-medium text-neutral-100">Shortcut</div>
        <p className="mb-3 text-xs text-neutral-400">Works from any app, even when the dashboard is hidden.</p>
        <KillMethodPicker value={settings?.killShortcut ?? "CommandOrControl+Shift+KeyK"} onSave={saveShortcut} />
        {status && !status.shortcutRegistered && (
          <div className="mt-3">
            <Notice tone="warn">Windows didn't accept this shortcut, probably because another app already uses it. Pick a different one.</Notice>
          </div>
        )}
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
