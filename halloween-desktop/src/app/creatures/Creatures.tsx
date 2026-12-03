import { useEffect, useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import SpritePreview from "@/components/SpritePreview";
import { Button, Card, Notice, PageHeader, Toggle } from "@/components/ui";
import { api, errorMessage } from "@/services/api";
import { useApp } from "@/stores/app";
import type { CreatureDefinition } from "@/types";

function moveAnim(def: CreatureDefinition): string {
  for (const n of ["crawl", "walk", "float", "idle"]) if (def.animations[n]) return n;
  return Object.keys(def.animations)[0] ?? "idle";
}

export default function Creatures() {
  const { creatures, status, refreshCreatures, refreshStatus } = useApp();
  const [note, setNote] = useState<string | null>(null);
  const lifetime = status?.lifetimeKills ?? 0;

  useEffect(() => void refreshCreatures(), []);

  const setEnabled = async (id: string, enabled: boolean) => {
    try {
      await api.setCreatureEnabled(id, enabled);
      await refreshCreatures();
    } catch (e) {
      setNote(errorMessage(e));
    }
  };

  const setWeight = async (id: string, weight: number) => {
    try {
      await api.setCreatureWeight(id, weight);
      await refreshCreatures();
    } catch (e) {
      setNote(errorMessage(e));
    }
  };

  const summon = async (id: string) => {
    setNote(null);
    try {
      await api.summon(id);
      setNote("Summoned!");
      void refreshStatus();
    } catch (e) {
      setNote(errorMessage(e));
    } finally {
      setTimeout(() => setNote(null), 2500);
    }
  };

  const totalWeight = creatures.filter((c) => c.enabled).reduce((s, c) => s + c.spawnWeight, 0) || 1;

  return (
    <>
      <PageHeader title="Creatures" subtitle="Choose who haunts your desktop and how often." art="bat" />
      {note && (
        <div className="mb-4">
          <Notice>{note}</Notice>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {creatures.map((def) => {
          const locked = def.unlockKills > lifetime;
          const share = def.enabled ? Math.round((def.spawnWeight / totalWeight) * 100) : 0;
          return (
            <Card key={def.id}>
              <div className="flex gap-4">
                <div className="relative">
                  <SpritePreview def={def} animation={moveAnim(def)} size={96} />
                  {locked && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/70 text-neutral-300">
                      <Lock className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold">{def.name}</h3>
                      <p className="text-xs capitalize text-neutral-500">
                        {def.category}
                        {def.isCustom ? " · custom" : ""} · {def.movementType} movement
                      </p>
                    </div>
                    {!locked && <Toggle checked={def.enabled} onChange={(v) => void setEnabled(def.id, v)} />}
                  </div>

                  {locked ? (
                    <p className="mt-3 text-sm text-amber-300/90">Unlocks at {def.unlockKills} lifetime kills ({def.unlockKills - lifetime} to go).</p>
                  ) : (
                    <>
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-xs text-neutral-500">
                          <span>Spawn weight</span>
                          <span>
                            {def.spawnWeight} · ~{share}% of spawns
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={60}
                          value={def.spawnWeight}
                          disabled={!def.enabled}
                          onChange={(e) => void setWeight(def.id, Number(e.target.value))}
                          className="w-full accent-orange-500 disabled:opacity-40"
                        />
                      </div>
                      <div className="mt-2">
                        <Button variant="ghost" onClick={() => void summon(def.id)} disabled={!status?.overlayActive}>
                          <Sparkles className="h-3.5 w-3.5" /> Summon now
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
