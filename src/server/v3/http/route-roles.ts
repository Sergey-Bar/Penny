import type { WorkspaceRole } from "@penny/contracts";

/**
 * Role policy for v3 routes, mirrored from tests/fixtures/route-policy.json and enforced by the
 * route kit as the default whenever a route does not declare roles explicitly. Keeping it here
 * means a legacy-migrated handler cannot silently accept a viewer for a write.
 */
const ROUTE_ROLES: Record<string, Record<string, readonly WorkspaceRole[]>> = {
  "/api/v3/push/config": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/push/subscribe": {
    POST: ["editor"],
    DELETE: ["editor"],
  },
  "/api/v3/push/test": {
    POST: ["admin"],
  },
  "/api/v3/usage": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin"],
  },
  "/api/v3/update": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin"],
  },
  "/api/v3/health": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/sync/conflicts": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/sync/conflicts/[id]/resolve": {
    POST: ["admin", "editor"],
  },
  "/api/v3/today": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/transactions/summary": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/transactions/merchants": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/categories": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/categories/[id]": {
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/categories/[id]/detail": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/categories/budget-modes": {
    PUT: ["admin", "editor"],
  },
  "/api/v3/diagnostics": {
    GET: ["admin"],
  },
  "/api/v3/data/export": {
    GET: ["admin"],
  },
  "/api/v3/data/wipe": {
    POST: ["admin"],
  },
  "/api/v3/backup": {
    GET: ["admin"],
    POST: ["admin"],
  },
  "/api/v3/backup/restore": {
    POST: ["admin"],
  },
  "/api/v3/devices": {
    GET: ["admin"],
    POST: ["admin"],
  },
  "/api/v3/devices/[id]": {
    DELETE: ["admin"],
  },
  "/api/v3/transactions": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/transactions/[id]/category": {
    POST: ["admin", "editor"],
  },
  "/api/v3/transactions/[id]/exclude": {
    POST: ["admin", "editor"],
  },
  "/api/v3/transactions/[id]/approve": {
    POST: ["admin", "editor"],
  },
  "/api/v3/plan": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/wealth": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/obligations": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/household": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/pip": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/accounts": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/recap": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/preferences": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/pivot": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/overdraft": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/reports/net-worth-drivers": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/wellbeing": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/trackers/spend": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/settings": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin"],
  },
  "/api/v3/payees": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/currencies": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/planned": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/planned/[id]": {
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/planned/act": {
    POST: ["admin", "editor"],
  },
  "/api/v3/rules": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/rules/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/rules/preview": {
    POST: ["admin", "editor"],
  },
  "/api/v3/rules/undo": {
    POST: ["admin", "editor"],
  },
  "/api/v3/excluded-merchants": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/excluded-merchants/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/transactions/manual": {
    POST: ["admin", "editor"],
  },
  "/api/v3/goals": {
    POST: ["admin", "editor"],
  },
  "/api/v3/assets": {
    POST: ["admin", "editor"],
  },
  "/api/v3/plan/budget": {
    POST: ["admin", "editor"],
  },
  "/api/v3/business": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/business/profile": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/business/vat": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/business/export": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/tax/lots": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/tax/sales": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/tax/dividends": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/tax/summary": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/planning/inputs": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/planning/overrides": {
    POST: ["admin", "editor"],
  },
  "/api/v3/health/ready": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/metrics": {
    GET: ["admin"],
  },
};

export function rolesForRoute(scope: string, method: string): readonly WorkspaceRole[] | undefined {
  const path = scope.startsWith("/") ? scope : `/api/${scope.replace(/^\/+/, "")}`;
  return ROUTE_ROLES[path]?.[method.toUpperCase()];
}
