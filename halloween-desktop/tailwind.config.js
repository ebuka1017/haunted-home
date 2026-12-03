/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Halloween palette seeds; full token system built in later design tasks.
        blood: "#7f1d1d",
        bone: "#e7e5e4",
        pumpkin: "#ea580c",
        hex: "#0a0a0a",
      },
    },
  },
  plugins: [],
};
