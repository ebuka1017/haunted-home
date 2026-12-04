/**
 * Helpers for global shortcuts. Shortcuts are stored in Tauri's accelerator spelling, e.g.
 * "Control+Shift+KeyK", using physical key codes so a recorded shortcut does not depend on
 * the keyboard layout or on Shift changing the character ("Shift+1" stays "Digit1").
 */

const MODIFIER_CODES = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

export interface ComboEventLike {
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export type ComboResult = { kind: "combo"; spec: string } | { kind: "modifiers-only" } | { kind: "needs-modifier"; key: string };

/** Turn a keydown into an accelerator, or explain why it is not one yet. */
export function comboFromEvent(e: ComboEventLike): ComboResult {
  if (!e.code || MODIFIER_CODES.test(e.code)) return { kind: "modifiers-only" };
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Control");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");
  if (mods.length === 0) return { kind: "needs-modifier", key: e.code };
  return { kind: "combo", spec: [...mods, e.code].join("+") };
}

const NAMES: Record<string, string> = {
  CommandOrControl: "Ctrl",
  CmdOrCtrl: "Ctrl",
  CommandOrCtrl: "Ctrl",
  Control: "Ctrl",
  Ctrl: "Ctrl",
  Super: "Win",
  Meta: "Win",
  Command: "Win",
  Cmd: "Win",
  Alt: "Alt",
  Option: "Alt",
  Shift: "Shift",
  Space: "Space",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/** Human-readable keys of an accelerator, e.g. "Control+Shift+KeyK" → ["Ctrl","Shift","K"]. */
export function shortcutKeys(spec: string): string[] {
  if (!spec.trim()) return [];
  return spec.split("+").map((raw) => {
    const p = raw.trim();
    if (NAMES[p]) return NAMES[p];
    if (/^Key[A-Z]$/i.test(p)) return p.slice(3).toUpperCase();
    if (/^Digit\d$/i.test(p)) return p.slice(5);
    if (/^Numpad\d$/i.test(p)) return `Num ${p.slice(6)}`;
    return p.length === 1 ? p.toUpperCase() : p;
  });
}

export function prettyShortcut(spec: string): string {
  const keys = shortcutKeys(spec);
  return keys.length ? keys.join(" + ") : "Off";
}

/** Shortcuts offered as one-click choices. All avoid everyday app and Windows shortcuts. */
export const KILL_PRESETS: { spec: string; note: string }[] = [
  { spec: "CommandOrControl+Shift+KeyK", note: "The classic" },
  { spec: "CommandOrControl+Alt+KeyK", note: "If your editor already uses Ctrl+Shift+K" },
  { spec: "CommandOrControl+Alt+Space", note: "Big key, easy to hit" },
];

/** Same hotkey, different spelling ("CommandOrControl" and "Control" are equal on Windows). */
export function sameShortcut(a: string, b: string): boolean {
  return prettyShortcut(a).toLowerCase() === prettyShortcut(b).toLowerCase();
}
