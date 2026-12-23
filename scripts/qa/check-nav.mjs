#!/usr/bin/env node
/**
 * Navigation gate (BUG-10):
 *   - one navigation model: sidebar + mobile dock + command palette, with the page wheel and the
 *     duplicate analytics card removed;
 *   - legacy URLs redirect to the page that replaced them;
 *   - the navigation and routing tests pass.
 */
import fs from "node:fs";
import path from "node:path";
import { finishGate, ROOT } from "./gate-runner.mjs";

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];

const shell = read("src/components/layout/app-shell.tsx");
if (/PageWheelNav|page-wheel-nav/.test(shell)) problems.push("AppShell still mounts PageWheelNav");
if (/AnalyticsNav|analytics-nav/.test(shell)) problems.push("AppShell still mounts AnalyticsNav");
for (const rel of [
  "src/components/layout/page-wheel-nav.tsx",
  "src/components/analytics/analytics-nav.tsx",
])
  if (fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} still exists`);
for (const rel of [
  "src/components/layout/app-sidebar.tsx",
  "src/components/layout/mobile-dock.tsx",
  "src/components/layout/command-palette.tsx",
  "src/lib/navigation.ts",
])
  if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} is missing`);

const config = read("next.config.ts");
for (const [source, destination] of [
  ["/subscriptions", "/recurring"],
  ["/insights", "/overview?tab=ahead"],
  ["/settings/bank", "/settings/connections"],
])
  if (!config.includes(`source: "${source}"`) || !config.includes(`destination: "${destination}"`))
    problems.push(`next.config.ts lost the ${source} -> ${destination} redirect`);

for (const [route, view] of [
  ["today", "today"],
  ["focus", "focus"],
]) {
  const file = `src/app/${route}/page.tsx`;
  if (!fs.existsSync(path.join(ROOT, file))) {
    problems.push(`${file} is missing`);
    continue;
  }
  const text = read(file);
  if (!text.includes("redirect(") || !text.includes(`/?view=${view}`))
    problems.push(`${file} no longer redirects to /?view=${view}`);
}

// Legacy screens are query tabs of their content area now, not extra destinations.
for (const [route, target, tabSource] of [
  ["control", "/?view=today&tab=control", ["src/app/page.tsx", "FinancialControl"]],
  ["recap", "/overview?tab=recap", ["src/components/overview/overview-tabs.tsx", "RecapStory"]],
  ["pivot", "/reports?tab=pivot", ["src/app/reports/page.tsx", "PivotView"]],
  ["calendar", "/planned?tab=calendar", ["src/app/planned/page.tsx", "CalendarView"]],
]) {
  const file = `src/app/${route}/page.tsx`;
  if (!fs.existsSync(path.join(ROOT, file))) {
    problems.push(`${file} is missing`);
    continue;
  }
  if (!read(file).includes(`redirect("${target}")`))
    problems.push(`${file} no longer redirects to ${target}`);
  const [tabFile, component] = tabSource;
  if (!read(tabFile).includes(component))
    problems.push(`${tabFile} no longer renders the ${component} tab for ${target}`);
}
for (const [file, expression] of [
  ["src/app/page.tsx", 'params.tab === "control"'],
  ["src/app/overview/page.tsx", 'tab === "recap"'],
  ["src/app/reports/page.tsx", 'tab === "pivot"'],
  ["src/app/planned/page.tsx", 'tab === "calendar"'],
])
  if (!read(file).includes(expression)) problems.push(`${file} no longer reads ${expression}`);

const nav = read("src/lib/navigation.ts");
if ((nav.match(/export const NAVIGATION_GROUPS/g) ?? []).length !== 1)
  problems.push("navigation.ts must define NAVIGATION_GROUPS once");
const groupKeys = [...nav.matchAll(/^ {4}key: "([a-z]+)",\r?$/gm)].map((match) => match[1]);
if (
  JSON.stringify(groupKeys) !==
  JSON.stringify(["home", "money", "plan", "wealth", "household", "insights"])
)
  problems.push(
    `navigation groups are ${JSON.stringify(groupKeys)}, expected Home + five content areas`,
  );
// The mobile dock keeps the plan's five destinations: Home, Money, +, Plan, More.
const dock = read("src/components/layout/mobile-dock.tsx");
for (const needle of [
  'href: "/"',
  'href: "/transactions"',
  'href: "/transactions?add=1"',
  'href: "/planned"',
  'href: "/more"',
])
  if (!dock.includes(needle)) problems.push(`MobileDock is missing ${needle}`);
for (const label of ["groups.home", "groups.money", "groups.plan"])
  if (!dock.includes(`tNav("${label}")`)) problems.push(`MobileDock is missing the ${label} label`);

finishGate("check:nav", problems, [
  "tests/navigation-routes.test.ts",
  "tests/desktop-navigation.test.ts",
  "tests/active-workspace.test.ts",
]);
