// The 40 release-critical screens. They get the full browser matrix; every other route gets the
// Chromium smoke sweep. A route that stops existing fails the release-routes test, not silently.
export const RELEASE_ROUTES = [
  "/",
  "/focus",
  "/today",
  "/budget",
  "/budget/goals",
  "/transactions",
  "/reviews",
  "/accounts",
  "/overview",
  "/net-worth",
  "/investments",
  "/insurance",
  "/loans",
  "/groups",
  "/optimizations",
  "/learn",
  "/calculators",
  "/tax",
  "/housing",
  "/pension",
  "/business",
  "/household",
  "/inbox",
  "/benefits",
  "/settings",
  "/settings/privacy",
  "/settings/data",
  "/settings/bank",
  "/settings/categories",
  "/settings/connections",
  "/settings/releases",
  "/reconciliation",
  "/settings/sync-logs",
  "/ask",
  "/fi",
  "/life",
  "/planned",
  // Stateful screens last: setup force-reopens onboarding, so it must not disturb the sweep above.
  "/welcome",
  "/setup?force=1",
  "/lock",
] as const;

/** The path part of a release route, for validation against the page tree. */
export function releaseRoutePath(route: string): string {
  return route.split("?")[0]!;
}
