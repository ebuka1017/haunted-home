// Environment for running Rust tooling from any shell. On Windows, Git Bash puts its GNU
// `link` ahead of the MSVC linker and may not have Cargo on PATH; both break Rust builds.
// This drops Git/MSYS tool folders from PATH and puts ~/.cargo/bin first.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const cargoBin = path.join(os.homedir(), ".cargo", "bin");

export function rustEnv() {
  const sep = path.delimiter;
  const unixToolDir = /[\\/](usr[\\/]bin|mingw64[\\/]bin|msys64|cygwin)/i;
  const entries = (process.env.PATH || process.env.Path || "").split(sep).filter(Boolean);
  const cleaned = process.platform === "win32" ? entries.filter((p) => !unixToolDir.test(p)) : entries;
  const env = { ...process.env, PATH: [cargoBin, ...cleaned].join(sep) };
  delete env.Path;
  return env;
}

export function cargoExe() {
  const exe = path.join(cargoBin, process.platform === "win32" ? "cargo.exe" : "cargo");
  return fs.existsSync(exe) ? exe : "cargo";
}
