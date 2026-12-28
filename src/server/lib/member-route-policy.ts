/**
 * Pure path/method policy for workspace members. It has no database imports so both the v2.2
 * proxy path and the v3 PostgreSQL auth path share one rule set; an admin bypasses this check.
 */
export function allowedMemberRoute(
  path: string,
  method: string,
  role: "viewer" | "editor",
): boolean {
  if (
    /^\/api\/access(\/|$)/.test(path) ||
    (path === "/api/workspaces" && method === "GET") ||
    path === "/api/preferences" ||
    // Any household member may send the install heartbeat; the server gate keeps one row per day.
    (path === "/api/usage/ping" && method === "POST")
  )
    return true;
  // The v3 PostgreSQL surface: reads for every member, writes for editors. Health is open.
  if (/^\/api\/v3(\/|$)/.test(path)) {
    if (path === "/api/v3/health") return true;
    // Whole-workspace export and wipe, diagnostics, the audit history, sync tokens, test pushes
    // and install-wide settings stay with admins, as their v1 versions do. Reading the
    // install-wide switches is allowed for every member; changing them is admin-only.
    if (/^\/api\/v3\/(usage|update)$/.test(path) && method === "GET") return true;
    if (
      /^\/api\/v3\/(data|diagnostics|audit|devices|metrics|push\/test|backup|usage|update|companion)(\/|$)/.test(
        path,
      )
    )
      return false;
    if (path === "/api/v3/settings" && method !== "GET") return false;
    // Whole-workspace Finance 360 export stays with admins; a viewer may run read-only
    // calculators and dry-run previews, which are POST endpoints without writes.
    if (/^\/api\/v3\/finance360\/exports(\/|$)/.test(path)) return false;
    if (
      method === "POST" &&
      /^\/api\/v3\/finance360\/(?:pension\/(?:fit|compare|fee-impact)|connections\/[^/]+\/preview)$/.test(
        path,
      )
    )
      return true;
    // Import workbench history/pending reads stay editor-only, like the legacy routes.
    if (/^\/api\/v3\/import\/(batches|batch|pending)(\/|$)/.test(path)) return role === "editor";
    // Workspace management and managed-person writes are owner (admin) actions; admin bypasses here.
    if (/^\/api\/v3\/workspaces(\/|$)/.test(path)) return method === "GET";
    if (/^\/api\/v3\/managed\/?$/.test(path) && method !== "GET") return false;
    return method === "GET" || role === "editor";
  }
  // Member budgets are a household-wide admin setting, not a member read like /api/budgets.
  if (/^\/api\/budgets\/members(\/|$)/.test(path)) return false;
  if (/^\/api\/pip(\/|$)/.test(path)) {
    if (path === "/api/pip/data" && method === "DELETE") return false;
    // Viewers may read and ask; consent, memory, threads etc. are writes for editors.
    return method === "GET" || role === "editor" || (path === "/api/pip/chat" && method === "POST");
  }
  const reads =
    /^\/api\/(home|summary|cash-ahead|balance-forecast|control|plan|assets|fi|overview|recap|resilience|wellbeing|suggestions|insights|periodic|person-loans|budgets|categories|transactions|trash|payees|reconciliation|reports|insights|alerts|trackers|insurance|vault|tax|household|accounts|planned|notifications|pivot|calendar|today|inbox|mcp|managed|business\/(profile|vat)|performance|transfer-destinations|crypto\/watch-only|property-comparables|v1\/(transactions|networth|reports|pension))(\/|$)/;
  // Folder import is a server-wide setting that writes into the first workspace. Reads are
  // narrowed to admin in the route, because the response includes a local path and history.
  if (path === "/api/import/folder") return method === "GET";
  if (/^\/api\/import(\/|$)/.test(path)) return method === "GET" || role === "editor";
  if (method === "GET") return reads.test(path);
  if (role !== "editor") return false;
  return /^\/api\/(control|plan|periodic|person-loans|budgets|categories|transactions|trash|payees|reconciliation|reports|insights|alerts|trackers|insurance|vault|tax|household|accounts|planned|calendar|inbox|mcp|managed|transfer-destinations|crypto\/watch-only|property-comparables|business\/(profile|vat))(\/|$)/.test(
    path,
  );
}
