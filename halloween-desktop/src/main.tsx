import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import Overlay from "./overlay/Overlay";
import "./styles.css";

// Overlay windows are created with an initialization script that sets this global before
// any bundle code runs, so a transparent overlay never flashes the dashboard first.
declare global {
  interface Window {
    __HD_OVERLAY__?: { displayId: number };
  }
}

const overlay = window.__HD_OVERLAY__;
const root = ReactDOM.createRoot(document.getElementById("root")!);

if (overlay) {
  document.documentElement.classList.add("overlay-root");
  root.render(<Overlay displayId={overlay.displayId} />);
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
