/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Core Halloween identity. Surfaces carry a faint warm/violet cast so the app does
        // not read as generic flat near-black; accents meet contrast on those surfaces.
        hex: "#0c0a10", // app background (warm near-black, slight violet)
        panel: "#16131c", // card surface
        panel2: "#1f1a28", // raised surface / inputs
        line: "#2a2433", // hairline borders
        pumpkin: "#ea580c", // primary accent (fills)
        ember: "#fb923c", // accent text (brighter, higher contrast on dark)
        witch: "#a855f7", // secondary accent
        slime: "#4ade80", // success
        blood: "#b91c1c", // danger / blood (brightened for contrast)
        bone: "#f5f5f4", // brightest text
      },
      fontFamily: {
        display: ['"Georgia"', "ui-serif", "serif"],
      },
      boxShadow: {
        panel: "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.6)",
      },
    },
  },
  plugins: [],
};
