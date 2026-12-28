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
if (!context.includes("x-workspace-id"))
  problems.push("workspace-context.ts must read the proxy-validated workspace header");
if (!/Workspace access denied|FORBIDDEN|403/.test(context))
  problems.push("workspace-context.ts must refuse an invalid workspace header");
if (!/Number\.isSafeInteger|Number\.isInteger|parseInt|parseWorkspaceId/.test(context))
  problems.push("workspace-context.ts must parse and reject a non-numeric workspace header");
const proxyAuth = read("src/server/v3/auth/proxy-auth.ts");
if (!proxyAuth.includes("platformMembershipRole") || !proxyAuth.includes("workspace-access-denied"))
  problems.push("proxy-auth.ts must validate workspace membership before forwarding the header");

const roles = read("src/server/v3/http/route-roles.ts");
const policy = JSON.parse(read("tests/fixtures/route-policy.json"));
// Routes that are intentionally not tied to one household workspace (operational metrics and the
// server-wide push configuration). Everything else must be scoped to a workspace.
// Companion routes use an Ed25519 device signature and resolve the workspace from the device token,
// not from a browser session cookie or x-workspace-id header.
const COMPANION_NATIVE = new Set([
  "/api/v3/companion/pair",
  "/api/v3/companion/token",
  "/api/v3/companion/snapshot",
]);
const NON_WORKSPACE = new Set([
  "/api/v3/metrics",
  "/api/v3/push/config",
  "/api/v3/companion/pair",
  "/api/v3/companion/snapshot",
  "/api/v3/companion/token",
  "/api/v3/capabilities",
  "/api/v3/cron",
]);
for (const [route, entry] of Object.entries(policy)) {
  if (!route.startsWith("/api/v3/")) continue;
  if (COMPANION_NATIVE.has(route)) continue;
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
  if (COMPANION_NATIVE.has(route)) continue;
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
