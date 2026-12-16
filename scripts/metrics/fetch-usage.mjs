#!/usr/bin/env node
/**
 * Fetches the collector's rounded public summary and writes website/assets/usage.json.
 * The site is baked from that committed snapshot; visitors never call the collector.
 *
 *   PENNY_USAGE_SUMMARY_URL=https://.../v1/public npm run metrics:usage
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const TARGET = path.join(ROOT, "website", "assets", "usage.json");
const KEYS = ["schema", "households30d", "households7d", "installsTotal", "generatedAt"];
const METRICS = ["households30d", "households7d", "installsTotal"];

const isNonNegativeIntegerOrNull = (value) =>
  value === null || (Number.isSafeInteger(value) && value >= 0);

/** The exact public shape; anything else leaves the last snapshot and pages untouched. */
export function validateUsageSummary(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { ok: false, error: "summary is not an object" };
  const keys = Object.keys(value).sort();
  if (keys.length !== KEYS.length || keys.some((key) => !KEYS.includes(key)))
    return { ok: false, error: `summary keys must be exactly ${KEYS.join(", ")}` };
  if (value.schema !== 1) return { ok: false, error: "schema must be 1" };
  for (const key of METRICS)
    if (!isNonNegativeIntegerOrNull(value[key]))
      return { ok: false, error: `${key} must be a non-negative integer or null` };
  if (typeof value.generatedAt !== "string" || !Number.isFinite(Date.parse(value.generatedAt)))
    return { ok: false, error: "generatedAt must be an ISO date-time" };
  return { ok: true, value };
}

async function main() {
  const url = process.env.PENNY_USAGE_SUMMARY_URL?.trim();
  if (!url) {
    console.error("fetch-usage: PENNY_USAGE_SUMMARY_URL is empty; keeping the last snapshot.");
    process.exit(1);
  }
  let summary;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "penny-metrics" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`collector answered ${response.status} ${response.statusText}`);
    summary = await response.json();
  } catch (error) {
    console.error(
      `fetch-usage: ${error instanceof Error ? error.message : String(error)}; keeping the last snapshot.`,
    );
    process.exit(1);
  }
  const checked = validateUsageSummary(summary);
  if (!checked.ok) {
    console.error(`fetch-usage: ${checked.error}; keeping the last snapshot.`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, `${JSON.stringify(checked.value, null, 2)}\n`);
  console.log(`wrote ${path.relative(ROOT, TARGET)}`);
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) await main();
