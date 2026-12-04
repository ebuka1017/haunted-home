// Run the Tauri CLI with a Rust-friendly environment from any shell (see rust-env.mjs).
// Usage: node scripts/tauri.mjs <tauri args>     e.g. node scripts/tauri.mjs build --no-bundle
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rustEnv } from "./rust-env.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "node_modules", "@tauri-apps", "cli", "tauri.js");
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: root, env: rustEnv(), stdio: "inherit" });
if (result.error) {
  console.error(`Could not run the Tauri CLI (${result.error.message}). Run pnpm install first.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
