import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import Launcher from "./launcher/Launcher";
import Overlay from "./overlay/Overlay";
import "./styles.css";

// Overlay and launcher windows are created with an initialization script that sets one of
// these globals before any bundle code runs, so a transparent window never flashes the
// dashboard first.
declare global {
  interface Window {
    __HD_OVERLAY__?: { displayId: number };
    __HD_LAUNCHER__?: boolean;
  }
}

const root = ReactDOM.createRoot(document.getElementById("root")!);

if (window.__HD_OVERLAY__) {
  document.documentElement.classList.add("overlay-root");
  root.render(<Overlay displayId={window.__HD_OVERLAY__.displayId} />);
} else if (window.__HD_LAUNCHER__) {
  document.documentElement.classList.add("overlay-root");
  root.render(<Launcher />);
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
