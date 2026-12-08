// One list for the render and accessibility gates. Adding a core screen updates both.
export const CORE_ROUTES = [
  "/",
  "/focus",
  "/today",
  "/budget",
  "/transactions",
  "/accounts",
  "/overview",
  "/net-worth",
  "/investments",
  "/insurance",
  "/benefits",
  "/settings",
  "/settings/privacy",
  "/settings/connections",
  // Screens outside the main shell: first-run welcome, the wizard (force re-opens it), and the lock.
  "/welcome",
  "/setup?force=1",
  "/lock",
];
