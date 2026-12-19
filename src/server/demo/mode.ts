/**
 * Demo mode runs the whole app on a made-up household in its own data folder
 * (PENNY_DATA_DIR), so nothing real is read or written. It is opt-in through
 * PENNY_DEMO=1; the scripts in scripts/demo.mjs set it.
 * On Vercel and Render it is always on: a public host must never hold a real household's data.
 */
export function isDemoMode(env: Record<string, string | undefined> = process.env): boolean {
  if (isHostedDemo(env)) return true;
  const value = env.PENNY_DEMO?.trim().toLowerCase();
  return value === "1" || value === "true";
}

/** Shown when the demo is asked to do anything that would leave the machine. */
/**
 * Running on Vercel or Render (the public demo). Render sets RENDER on every service, and the
 * host guard trusts its onrender.com name, so the code itself, not render.yaml, must force demo.
 */
export const isHostedDemo = (env: Record<string, string | undefined> = process.env) =>
  !!env.VERCEL || !!env.RENDER;

/**
 * Read-only demo: every screen and every preview works, but nothing is saved.
 * The public demo is always read-only, because one shared instance must not turn
 * one visitor's edits into another visitor's data. A local demo opts in with
 * PENNY_DEMO_READONLY=1 (or `npm run demo -- --read-only`).
 */
export function isReadOnlyDemo(env: Record<string, string | undefined> = process.env): boolean {
  if (isHostedDemo(env)) return true;
  if (!isDemoMode(env)) return false;
  const value = env.PENNY_DEMO_READONLY?.trim().toLowerCase();
  return value === "1" || value === "true";
}

export const DEMO_BLOCKED_MESSAGE =
  "מצב דמו: הפעולה כבויה והנתונים כאן הם לדוגמה. (Demo mode: this action is off and this household is sample data.)";
