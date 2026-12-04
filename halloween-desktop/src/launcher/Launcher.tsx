import { useRef, useState } from "react";
import pumpkins from "@/assets/props/pumpkin-group.png";
import { api } from "@/services/api";

/** Movement (CSS px) before a press counts as a drag instead of a click. */
const DRAG_THRESHOLD = 6;

/**
 * The pumpkin launcher: a small always-on-top window in a screen corner. Click it to open
 * the dashboard. Drag it and the OS moves the window; Rust snaps it to the nearest corner
 * when the mouse is released. It never takes keyboard focus, so the tray icon remains the
 * keyboard route to the dashboard.
 */
export default function Launcher() {
  const press = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const [pressed, setPressed] = useState(false);

  const reset = () => {
    press.current = null;
    setPressed(false);
  };

  return (
    <div className="flex h-screen w-screen select-none items-center justify-center" onContextMenu={(e) => e.preventDefault()}>
      <button
        type="button"
        aria-label="Open Halloween Desktop"
        title="Open Halloween Desktop. Drag to move to another corner."
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = { x: e.screenX, y: e.screenY };
          dragging.current = false;
          setPressed(true);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || dragging.current) return;
          if (Math.hypot(e.screenX - p.x, e.screenY - p.y) >= DRAG_THRESHOLD) {
            // From here the OS owns the drag; the release never reaches this page.
            dragging.current = true;
            reset();
            void api.launcherDragStart();
          }
        }}
        onPointerUp={() => {
          const wasPress = press.current !== null && !dragging.current;
          reset();
          if (wasPress) void api.openDashboard();
        }}
        onPointerCancel={reset}
        className={`relative h-[88%] w-[88%] cursor-pointer rounded-full transition-transform duration-150 ease-out focus:outline-none ${
          pressed ? "scale-95" : "hover:scale-[1.06]"
        }`}
      >
        <span
          aria-hidden
          className="candle-flicker absolute inset-[18%] rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.45)_0%,rgba(234,88,12,0.18)_45%,transparent_72%)]"
        />
        <img src={pumpkins} alt="" draggable={false} className="relative h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" />
      </button>
    </div>
  );
}
