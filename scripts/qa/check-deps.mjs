#!/usr/bin/env node
/**
 * Dependency hygiene: direct dependencies are exact, present in the lockfile at that version, and
 * the lockfile root agrees with package.json. Unused code/dependencies are knip's job.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
const root = lock.packages?.[""] ?? {};
const failures = [];

const direct = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
for (const [name, version] of Object.entries(direct)) {
  const alias = /^npm:([^@]+)@(\d+\.\d+\.\d+.*)$/.exec(version);
  const effective = alias ? alias[2] : version;
  if (!alias && !/^\d+\.\d+\.\d+/.test(version))
    failures.push(`${name}: direct dependency must be an exact version, found ${version}`);
  const declared = root.dependencies?.[name] ?? root.devDependencies?.[name];
  if (declared === undefined) failures.push(`${name}: missing from the lockfile root`);
  else if (declared !== version)
    failures.push(`${name}: package.json ${version} != lockfile ${declared}`);
  const locked = lock.packages?.[`node_modules/${name}`]?.version;
  if (!locked) failures.push(`${name}: no lockfile package entry`);
  else if (locked !== effective)
    failures.push(`${name}: locked ${locked} != declared ${effective}`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`dependencies: ${Object.keys(direct).length} direct, exact and locked`);
