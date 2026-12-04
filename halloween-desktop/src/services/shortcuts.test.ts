import { describe, expect, it } from "vitest";
import { comboFromEvent, prettyShortcut, sameShortcut, shortcutKeys } from "./shortcuts";

const ev = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
});

describe("comboFromEvent", () => {
  it("records modifiers plus the physical key code", () => {
    expect(comboFromEvent(ev("KeyK", { ctrlKey: true, shiftKey: true }))).toEqual({ kind: "combo", spec: "Control+Shift+KeyK" });
    expect(comboFromEvent(ev("F9", { altKey: true }))).toEqual({ kind: "combo", spec: "Alt+F9" });
  });

  it("uses the physical key, so Shift+1 stays Digit1 instead of '!'", () => {
    expect(comboFromEvent(ev("Digit1", { ctrlKey: true, shiftKey: true }))).toEqual({ kind: "combo", spec: "Control+Shift+Digit1" });
  });

  it("waits while only modifiers are held", () => {
    expect(comboFromEvent(ev("ShiftLeft", { shiftKey: true }))).toEqual({ kind: "modifiers-only" });
    expect(comboFromEvent(ev("ControlRight", { ctrlKey: true }))).toEqual({ kind: "modifiers-only" });
  });

  it("asks for a modifier when a bare key is pressed", () => {
    expect(comboFromEvent(ev("KeyK"))).toEqual({ kind: "needs-modifier", key: "KeyK" });
  });
});

describe("shortcut display", () => {
  it("shows friendly key names", () => {
    expect(shortcutKeys("CommandOrControl+Shift+KeyK")).toEqual(["Ctrl", "Shift", "K"]);
    expect(prettyShortcut("Super+Alt+Digit3")).toBe("Win + Alt + 3");
    expect(prettyShortcut("Control+Alt+Space")).toBe("Ctrl + Alt + Space");
    expect(prettyShortcut("")).toBe("Off");
  });

  it("treats equivalent spellings as the same shortcut", () => {
    expect(sameShortcut("CommandOrControl+Shift+KeyK", "Control+Shift+KeyK")).toBe(true);
    expect(sameShortcut("Control+Shift+KeyK", "Control+Alt+KeyK")).toBe(false);
  });
});
