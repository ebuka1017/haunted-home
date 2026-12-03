import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Plus, Trash2, Upload } from "lucide-react";
import SpritePreview from "@/components/SpritePreview";
import { Art } from "@/components/art";
import { Button, Card, Notice, PageHeader } from "@/components/ui";
import { errorMessage } from "@/services/api";
import { invalidateAsset } from "@/overlay/sprites";
import { useApp } from "@/stores/app";
import type { AnimationDef, CreatureCategory, CreatureDefinition, MovementType } from "@/types";

interface Imported {
  assetId: string;
  name: string;
  width: number;
  height: number;
}

interface AnimRow {
  name: string;
  frames: string;
  fps: number;
  loop: boolean;
}

const CATEGORIES: CreatureCategory[] = ["spider", "cockroach", "ghost", "frankenstein", "rat", "clown", "zombie", "doll", "monster", "other"];
const MOVEMENTS: MovementType[] = ["spider", "cockroach", "ghost", "frankenstein", "clown", "static"];

function parseFrames(s: string): number[] {
  return s
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0);
}

const DEFAULT_ANIMS: AnimRow[] = [
  { name: "idle", frames: "0 1 2 3", fps: 6, loop: true },
  { name: "walk", frames: "4 5 6 7", fps: 10, loop: true },
  { name: "death", frames: "8 9 10", fps: 10, loop: false },
];

export default function Workshop() {
  const { creatures, refreshCreatures } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState<Imported | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CreatureCategory>("monster");
  const [movement, setMovement] = useState<MovementType>("frankenstein");
  const [frameW, setFrameW] = useState(128);
  const [frameH, setFrameH] = useState(128);
  const [speed, setSpeed] = useState(60);
  const [health, setHealth] = useState(2);
  const [scale, setScale] = useState(1);
  const [weight, setWeight] = useState(10);
  const [hitboxW, setHitboxW] = useState(80);
  const [hitboxH, setHitboxH] = useState(80);
  const [anims, setAnims] = useState<AnimRow[]>(DEFAULT_ANIMS);
  const [spawnAnim, setSpawnAnim] = useState("idle");
  const [deathAnim, setDeathAnim] = useState("death");
  const [note, setNote] = useState<{ tone: "info" | "warn" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const customs = creatures.filter((c) => c.isCustom);
  useEffect(() => void refreshCreatures(), []);

  const framesPerSheet = useMemo(() => {
    if (!imported || frameW < 1 || frameH < 1) return 0;
    return Math.floor(imported.width / frameW) * Math.floor(imported.height / frameH);
  }, [imported, frameW, frameH]);

  const resetForm = () => {
    setImported(null);
    setEditingId(null);
    setName("");
    setCategory("monster");
    setMovement("frankenstein");
    setFrameW(128);
    setFrameH(128);
    setSpeed(60);
    setHealth(2);
    setScale(1);
    setWeight(10);
    setHitboxW(80);
    setHitboxH(80);
    setAnims(DEFAULT_ANIMS);
    setSpawnAnim("idle");
    setDeathAnim("death");
  };

  const onFile = async (file: File) => {
    setNote(null);
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const result = await invoke<Imported>("import_sprite", buf, { headers: { "x-file-name": encodeURIComponent(file.name) } });
      setImported(result);
      if (!name) setName(result.name);
      setNote({ tone: "info", text: `Imported ${result.width}×${result.height}px.` });
    } catch (e) {
      setNote({ tone: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  // Build a definition-like object for the live preview (and for saving).
  const animations = useMemo(() => {
    const out: Record<string, AnimationDef> = {};
    for (const a of anims) {
      const n = a.name.trim();
      if (n) out[n] = { frames: parseFrames(a.frames), fps: a.fps, loop: a.loop };
    }
    return out;
  }, [anims]);

  const previewDef: CreatureDefinition | null = imported
    ? {
        id: editingId ?? "preview",
        name: name || "Preview",
        category,
        sprite: `${imported.assetId}.png`,
        frameWidth: frameW,
        frameHeight: frameH,
        animations,
        behaviour: movement,
        enabled: true,
        isCustom: true,
        spawnWeight: weight,
        health,
        hitbox: { width: hitboxW, height: hitboxH },
        displayScale: scale,
        movementType: movement,
        movementSpeed: speed,
        spawnAnimation: spawnAnim,
        deathAnimation: deathAnim,
        assetPath: `asset:${imported.assetId}`,
        unlockKills: 0,
      }
    : null;

  const previewAnim = animations[spawnAnim] ? spawnAnim : Object.keys(animations)[0] ?? "idle";

  const save = async () => {
    if (!imported) return;
    setBusy(true);
    setNote(null);
    try {
      const def = await invoke<CreatureDefinition>("save_custom_creature", {
        input: {
          id: editingId,
          name,
          category,
          assetId: imported.assetId,
          frameWidth: frameW,
          frameHeight: frameH,
          animations,
          movementType: movement,
          movementSpeed: speed,
          spawnWeight: weight,
          spawnAnimation: spawnAnim,
          deathAnimation: deathAnim,
          hitbox: { width: hitboxW, height: hitboxH },
          displayScale: scale,
          health,
          enabled: true,
        },
      });
      invalidateAsset(imported.assetId);
      await refreshCreatures();
      setNote({ tone: "info", text: `Saved “${def.name}”. It will start appearing on your desktop.` });
      resetForm();
    } catch (e) {
      setNote({ tone: "error", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const edit = (def: CreatureDefinition) => {
    const assetId = def.assetPath.replace("asset:", "");
    setImported({ assetId, name: def.name, width: Math.floor(def.frameWidth * 8), height: def.frameHeight });
    setEditingId(def.id);
    setName(def.name);
    setCategory(def.category);
    setMovement(def.movementType);
    setFrameW(def.frameWidth);
    setFrameH(def.frameHeight);
    setSpeed(def.movementSpeed);
    setHealth(def.health);
    setScale(def.displayScale);
    setWeight(def.spawnWeight);
    setHitboxW(def.hitbox.width);
    setHitboxH(def.hitbox.height);
    setAnims(Object.entries(def.animations).map(([name, a]) => ({ name, frames: a.frames.join(" "), fps: a.fps, loop: a.loop })));
    setSpawnAnim(def.spawnAnimation);
    setDeathAnim(def.deathAnimation);
    setNote({ tone: "info", text: `Editing “${def.name}”. Re-import the sheet if you want to change the artwork.` });
  };

  const del = async (id: string) => {
    try {
      await invoke("delete_custom_creature", { id });
      await refreshCreatures();
      if (editingId === id) resetForm();
    } catch (e) {
      setNote({ tone: "error", text: errorMessage(e) });
    }
  };

  const animNames = Object.keys(animations);

  return (
    <>
      <PageHeader title="Workshop" subtitle="Import your own PNG sprite sheet and turn it into a creature — no code required." art="cauldron" />
      {note && (
        <div className="mb-4">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card title={editingId ? "Edit creature" : "1 · Import a sprite sheet"}>
            <input ref={fileRef} type="file" accept="image/png" className="hidden" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
            <div className="flex items-center gap-3">
              <Button onClick={() => fileRef.current?.click()} disabled={busy}>
                <Upload className="h-4 w-4" /> {imported ? "Replace sheet" : "Choose PNG…"}
              </Button>
              {imported && (
                <span className="text-sm text-neutral-400">
                  {imported.width}×{imported.height}px · {framesPerSheet} frames available
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-neutral-500">PNG only, up to 10&nbsp;MB. Imported files are re-encoded and never executed.</p>
          </Card>

          {imported && (
            <>
              <Card title="2 · Details">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <L label="Name">
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1" />
                  </L>
                  <L label="Category">
                    <Select value={category} onChange={(v) => setCategory(v as CreatureCategory)} options={CATEGORIES} />
                  </L>
                  <L label="Frame width">
                    <Num value={frameW} onChange={setFrameW} />
                  </L>
                  <L label="Frame height">
                    <Num value={frameH} onChange={setFrameH} />
                  </L>
                  <L label="Movement">
                    <Select value={movement} onChange={(v) => setMovement(v as MovementType)} options={MOVEMENTS} />
                  </L>
                  <L label="Speed (px/s)">
                    <Num value={speed} onChange={setSpeed} />
                  </L>
                  <L label="Health (hits)">
                    <Num value={health} onChange={setHealth} />
                  </L>
                  <L label="Display scale">
                    <Num value={scale} onChange={setScale} step={0.1} />
                  </L>
                  <L label="Hitbox width">
                    <Num value={hitboxW} onChange={setHitboxW} />
                  </L>
                  <L label="Hitbox height">
                    <Num value={hitboxH} onChange={setHitboxH} />
                  </L>
                  <L label="Spawn weight">
                    <Num value={weight} onChange={setWeight} />
                  </L>
                </div>
              </Card>

              <Card title="3 · Animations" action={<Button variant="ghost" onClick={() => setAnims([...anims, { name: "", frames: "", fps: 8, loop: true }])}><Plus className="h-3.5 w-3.5" /> Add</Button>}>
                <p className="mb-2 text-xs text-neutral-500">Frames are counted left-to-right, top-to-bottom, starting at 0{imported ? ` (0–${Math.max(0, framesPerSheet - 1)})` : ""}.</p>
                <div className="space-y-2">
                  {anims.map((a, i) => {
                    const bad = parseFrames(a.frames).some((f) => framesPerSheet > 0 && f >= framesPerSheet);
                    return (
                      <div key={i} className="grid grid-cols-[1fr_1.4fr_auto_auto_auto] items-center gap-2">
                        <input placeholder="name" value={a.name} onChange={(e) => setAnims(anims.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm" />
                        <input placeholder="0 1 2 3" value={a.frames} onChange={(e) => setAnims(anims.map((x, j) => (j === i ? { ...x, frames: e.target.value } : x)))} className={`rounded border bg-neutral-900 px-2 py-1 text-sm ${bad ? "border-red-700" : "border-neutral-700"}`} />
                        <input type="number" min={1} max={60} value={a.fps} onChange={(e) => setAnims(anims.map((x, j) => (j === i ? { ...x, fps: Number(e.target.value) } : x)))} className="w-16 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm" title="fps" />
                        <label className="flex items-center gap-1 text-xs text-neutral-400">
                          <input type="checkbox" checked={a.loop} onChange={(e) => setAnims(anims.map((x, j) => (j === i ? { ...x, loop: e.target.checked } : x)))} className="accent-orange-500" /> loop
                        </label>
                        <button onClick={() => setAnims(anims.filter((_, j) => j !== i))} className="text-neutral-500 hover:text-red-400" aria-label="Remove">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <L label="Appears with">
                    <Select value={spawnAnim} onChange={setSpawnAnim} options={animNames} />
                  </L>
                  <L label="Dies with">
                    <Select value={deathAnim} onChange={setDeathAnim} options={animNames} />
                  </L>
                </div>
              </Card>

              <div className="flex gap-2">
                <Button onClick={() => void save()} disabled={busy}>
                  {editingId ? "Save changes" : "Save creature"}
                </Button>
                <Button variant="ghost" onClick={resetForm} disabled={busy}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Live preview">
            {previewDef ? (
              <div className="flex flex-col items-center gap-2">
                <SpritePreview def={previewDef} animation={previewAnim} size={160} />
                <span className="text-xs text-neutral-500">Playing “{previewAnim}”</span>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">Import a sheet to see it animate here.</p>
            )}
          </Card>

          <Card title={`Your creatures (${customs.length})`}>
            {customs.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-3 text-center">
                <Art name="cauldron" size={76} alt="" />
                <p className="text-sm text-neutral-500">No custom creatures yet. Import a sprite sheet to brew one up.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {customs.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 p-2">
                    <div className="flex items-center gap-2">
                      <SpritePreview def={c} animation={c.animations[c.spawnAnimation] ? c.spawnAnimation : Object.keys(c.animations)[0] ?? "idle"} size={48} />
                      <div>
                        <div className="text-sm">{c.name}</div>
                        <div className="text-xs capitalize text-neutral-500">{c.category}</div>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" onClick={() => edit(c)}>
                        Edit
                      </Button>
                      <button onClick={() => void del(c.id)} className="rounded-lg border border-neutral-700 px-2 text-neutral-400 hover:border-red-700 hover:text-red-400" aria-label="Delete">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-wide text-neutral-500">{label}</span>
      {children}
    </label>
  );
}

function Num({ value, onChange, step = 1 }: { value: number; onChange: (n: number) => void; step?: number }) {
  return <input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1" />;
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 capitalize">
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
