import { useState } from "react";
import { Check } from "lucide-react";
import { errorMessage } from "@/services/api";
import { KILL_PRESETS, sameShortcut } from "@/services/shortcuts";
import ShortcutRecorder, { Keycaps } from "./ShortcutRecorder";

/** "How do you want to kill monsters?" — pick a ready-made shortcut or record your own. */
export default function KillMethodPicker({ value, onSave }: { value: string; onSave: (spec: string) => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const custom = !KILL_PRESETS.some((p) => sameShortcut(p.spec, value));

  const choose = async (spec: string) => {
    setError(null);
    try {
      await onSave(spec);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div>
      <div role="radiogroup" aria-label="Kill shortcut" className="grid gap-2 sm:grid-cols-3">
        {KILL_PRESETS.map((p) => {
          const active = sameShortcut(p.spec, value);
          return (
            <button
              key={p.spec}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => void choose(p.spec)}
              className={`relative flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
                active ? "border-pumpkin bg-pumpkin/10" : "border-line bg-panel2/40 hover:border-neutral-600 hover:bg-panel2"
              }`}
            >
              {active && <Check aria-hidden className="absolute right-2.5 top-2.5 h-4 w-4 text-ember" />}
              <Keycaps spec={p.spec} size="sm" />
              <span className="text-xs text-neutral-300">{p.note}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className={`mt-3 rounded-lg border p-3 ${custom ? "border-pumpkin bg-pumpkin/10" : "border-line"}`}>
        <div className="mb-2 flex items-center gap-2 text-sm text-neutral-200">
          {custom && <Check aria-hidden className="h-4 w-4 text-ember" />}
          {custom ? "Your own shortcut" : "Or record your own"}
        </div>
        <ShortcutRecorder value={value} hideValue={!custom} label={custom ? "Change" : "Record a shortcut"} onSave={onSave} />
      </div>
    </div>
  );
}
