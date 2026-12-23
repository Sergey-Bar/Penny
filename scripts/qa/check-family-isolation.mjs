#!/usr/bin/env node
/**
 * Family/household isolation gate:
 *   - every v3 API route has explicit role rules and is workspace scoped where it must be;
 *   - the workspace context module never trusts an unvalidated header;
 *   - the workspace, share, access and role regression tests pass.
 */
import fs from "node:fs";
import path from "node:path";
import { finishGate, ROOT } from "./gate-runner.mjs";

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];

const context = read("src/server/lib/workspace-context.ts");
if (!context.includes("accessEnabled"))
  problems.push("workspace-context.ts must resolve membership when user access is enabled");
if (!/FORBIDDEN|403/.test(context))
  problems.push("workspace-context.ts must refuse a foreign workspace header");
if (!/Number\.isInteger|parseInt|parseWorkspaceId/.test(context))
  problems.push("workspace-context.ts must parse and reject a non-numeric workspace header");

const roles = read("src/server/v3/http/route-roles.ts");
const policy = JSON.parse(read("tests/fixtures/route-policy.json"));
// Routes that are intentionally not tied to one household workspace header: operational metrics and
// server-wide push configuration, plus the native companion routes whose workspace comes from the
// signed device token rather than the workspace header.
const NON_WORKSPACE = new Set([
  "/api/v3/metrics",
  "/api/v3/push/config",
  "/api/v3/companion/pair",
  "/api/v3/companion/snapshot",
  "/api/v3/companion/token",
]);
for (const [route, entry] of Object.entries(policy)) {
  if (!route.startsWith("/api/v3/")) continue;
  if (!entry || typeof entry !== "object") continue;
  if (!/["']admin["']/.test(roles) || !roles.includes(route.replace(/\[[^\]]+\]/g, "[id]")))
    problems.push(`route-roles.ts has no role rule for ${route}`);
  if (
    entry.workspaceScoped !== true &&
    !NON_WORKSPACE.has(route) &&
    !/\/(auth|health|setup)/.test(route)
  )
    problems.push(`${route} is not marked workspaceScoped in route-policy.json`);
}

const v3Routes = [];
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.isDirectory()) walk(`${dir}/${entry.name}`);
    else if (entry.name === "route.ts") v3Routes.push(`${dir}/${entry.name}`);
  }
}
walk("src/app/api/v3");
for (const file of v3Routes) {
  const rel = file.replace("src/app", "");
  const route = rel.replace(/\/route\.ts$/, "");
  if (!roles.includes(route)) problems.push(`v3 route ${route} has no role rule in route-roles.ts`);
}

const requiredTests = [
  "tests/workspace-context.test.ts",
  "tests/workspace-policy.test.ts",
  "tests/workspace-split.test.ts",
  "tests/account-shares.test.ts",
  "tests/user-access.test.ts",
  "tests/access-route.test.ts",
];
for (const rel of requiredTests)
  if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} is missing`);

finishGate("check:family-isolation", problems, [
  ...requiredTests.map((rel) => rel),
  "tests/active-workspace.test.ts",
  "tests/v3-page-access.test.ts",
]);
