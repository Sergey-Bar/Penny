#!/usr/bin/env node
// Archives the built launcher binary as the signed `launcher` component for one platform.
//   node scripts/release/launcher.mjs --binary path --out out --version 4.1.0 --platform win32
import path from "node:path";
import { archiveLauncher } from "./components.mjs";

const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const binary = value("--binary");
const out = value("--out") ?? "out";
const version = value("--version");
const platform = value("--platform") ?? process.platform;
if (!binary || !version) {
  console.error(
    "usage: launcher.mjs --binary <path> --version x.y.z --out dir --platform win32|linux",
  );
  process.exit(2);
}
try {
  const file = archiveLauncher({
    root: process.cwd(),
    sourceBinary: path.resolve(binary),
    outDir: path.resolve(out),
    version,
    platform,
  });
  console.log(`launcher component written: ${file}`);
} catch (error) {
  console.error(`launcher component: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
