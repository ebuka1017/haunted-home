// Run cargo for src-tauri from any shell (see rust-env.mjs for why).
// Usage: node scripts/cargo.mjs <cargo args>     e.g. node scripts/cargo.mjs test --lib
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargoExe, rustEnv } from "./rust-env.mjs";

const crateDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-tauri");
const result = spawnSync(cargoExe(), process.argv.slice(2), { cwd: crateDir, env: rustEnv(), stdio: "inherit" });
if (result.error) {
  console.error(`Could not run cargo (${result.error.message}). Install Rust from https://rustup.rs and the MSVC Build Tools.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
