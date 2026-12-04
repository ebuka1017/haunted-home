import { useEffect, useRef, useState } from "react";
import { Keyboard } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import { comboFromEvent, shortcutKeys } from "@/services/shortcuts";
import { Button } from "./ui";

export function Keycaps({ spec, size = "md" }: { spec: string; size?: "sm" | "md" }) {
  const keys = shortcutKeys(spec);
  if (keys.length === 0) return <span className="text-sm text-neutral-400">Off</span>;
  const cap = size === "sm" ? "min-w-[1.6rem] px-1.5 py-0.5 text-xs" : "min-w-[2rem] px-2 py-1 text-sm";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {keys.map((k, i) => (
        <kbd key={`${k}-${i}`} className={`inline-flex items-center justify-center rounded-md border border-line border-b-2 bg-panel2 font-semibold text-bone ${cap}`}>
          {k}
        </kbd>
      ))}
    </span>
  );
}

/**
 * Click "Change", press a combination, done. While recording, the app's own global
 * hotkeys are released so Windows delivers the key press here instead of firing a shot.
 * `onSave` returns an error message (or throws) when the combination is refused.
 */
export default function ShortcutRecorder({
  value,
  onSave,
  allowOff = false,
  hideValue = false,
  label = "Change",
}: {
  value: string;
  onSave: (spec: string) => Promise<void>;
  allowOff?: boolean;
  /** Hide the current keys (when they are already shown elsewhere, e.g. as a selected preset). */
  hideValue?: boolean;
  label?: string;
}) {
  const [recording, setRecording] = useState(false);
  const [held, setHeld] = useState<string>("");
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const stop = () => {
    setRecording(false);
    setHeld("");
    setHint(null);
    void api.resumeHotkeys().catch(() => undefined);
  };

  const start = async () => {
    setError(null);
    setHint(null);
    await api.suspendHotkeys().catch(() => undefined);
    setRecording(true);
    requestAnimationFrame(() => boxRef.current?.focus());
  };

  const save = async (spec: string) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(spec);
      stop();
    } catch (e) {
      setError(errorMessage(e));
      // Stay in recording mode so the user can try another combination straight away.
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "keyup") {
        if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) setHeld("");
        return;
      }
      if (e.code === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        stop();
        return;
      }
      const r = comboFromEvent(e);
      if (r.kind === "modifiers-only") {
        setHeld([e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean).join("+"));
        setHint(null);
      } else if (r.kind === "needs-modifier") {
        setHint("Hold Ctrl, Alt, Shift or Win as well, so normal typing is never affected.");
      } else if (!busy) {
        setHeld(r.spec);
        void save(r.spec);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    };
    // save/stop only read state through setters, so the listener need not be rebound.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, busy]);

  // Never leave the hotkeys released if the component goes away mid-recording.
  useEffect(() => () => void api.resumeHotkeys().catch(() => undefined), []);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {recording ? (
          <div
            ref={boxRef}
            tabIndex={-1}
            aria-live="polite"
            className="flex min-h-[2.5rem] min-w-[14rem] items-center gap-2 rounded-lg border border-ember bg-panel2/60 px-3 py-1.5 outline-none ring-2 ring-ember/40"
          >
            <Keyboard aria-hidden className="h-4 w-4 text-ember motion-safe:animate-pulse" />
            {held ? <Keycaps spec={held} /> : <span className="text-sm text-neutral-200">Press your shortcut…</span>}
          </div>
        ) : (
          !hideValue && <Keycaps spec={value} />
        )}
        {recording ? (
          <Button variant="ghost" onClick={stop} disabled={busy}>
            Cancel
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => void start()}>
              <Keyboard className="h-4 w-4" /> {label}
            </Button>
            {allowOff && value && (
              <Button variant="ghost" onClick={() => void save("")}>
                Turn off
              </Button>
            )}
          </>
        )}
      </div>
      {recording && !error && <p className="mt-2 text-xs text-neutral-400">{hint ?? "Use Ctrl, Alt, Shift or Win plus a key. Press Esc to cancel."}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
