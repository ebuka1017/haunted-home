import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
// Tauri expects a fixed port + the Vite dev server to be reachable on localhost.
export default defineConfig({
    plugins: [react()],
    clearScreen: false,
    resolve: {
        alias: { "@": path.resolve(__dirname, "./src") },
    },
    server: {
        port: 1420,
        strictPort: true,
        host: "127.0.0.1",
        watch: { ignored: ["**/src-tauri/**"] },
    },
    envPrefix: ["VITE_", "TAURI_ENV_"],
    build: {
        target: "es2021",
        minify: "esbuild",
        sourcemap: false,
    },
});
