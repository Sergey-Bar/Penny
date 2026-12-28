import type { WorkspaceRole } from "@penny/contracts";

/**
 * Role policy for v3 routes, mirrored from tests/fixtures/route-policy.json and enforced by the
 * route kit as the default whenever a route does not declare roles explicitly. Keeping it here
 * means a legacy-migrated handler cannot silently accept a viewer for a write.
 */
const ROUTE_ROLES: Record<string, Record<string, readonly WorkspaceRole[]>> = {
  "/api/v3/audit": {
    GET: ["admin"],
  },
  "/api/v3/shared-config": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/shared-config/preview": {
    POST: ["admin", "editor"],
  },
  "/api/v3/shared-config/apply": {
    POST: ["admin", "editor"],
  },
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
  "/api/v3/capabilities": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/cron": {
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
  "/api/v3/data/export/preview": {
    GET: ["admin"],
  },
  "/api/v3/data/export/jobs": {
    GET: ["admin"],
    POST: ["admin"],
  },
  "/api/v3/data/export/jobs/[id]": {
    GET: ["admin"],
  },
  "/api/v3/data/export/jobs/[id]/download": {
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
  "/api/v3/companion/challenges": {
    POST: ["admin"],
  },
  // Native companion routes authenticate by Ed25519 device signature and bind the workspace from
  // the device token, never from the workspace header. The role entries keep the shared policy
  // registry complete; nativeCompanion mode does not use them for cookie sessions.
  "/api/v3/companion/pair": {
    POST: ["admin"],
  },
  "/api/v3/companion/snapshot": {
    GET: ["admin"],
  },
  "/api/v3/companion/token": {
    POST: ["admin"],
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
  "/api/v3/accounts/[id]": {
    PATCH: ["admin", "editor"],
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
    PATCH: ["admin", "editor"],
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
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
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
  "/api/v3/setup/status": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/setup/onboarding": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/setup/recommended": {
    POST: ["admin", "editor"],
  },
  "/api/v3/setup/ai": {
    POST: ["admin", "editor"],
  },
  "/api/v3/setup/bank": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/setup/bank/test": {
    POST: ["admin", "editor"],
  },
  "/api/v3/documents/status": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/documents/[id]/apply": {
    POST: ["admin", "editor"],
  },
  "/api/v3/documents/[id]/match": {
    POST: ["admin", "editor"],
  },
  "/api/v3/workspaces": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin"],
  },
  "/api/v3/workspaces/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin"],
    DELETE: ["admin"],
  },
  "/api/v3/life": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/legacy": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/data/transactions": {
    DELETE: ["admin"],
  },
  "/api/v3/transactions/cash": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/transactions/tags": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/transactions/owners": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/transactions/kids": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/transactions/edit": {
    POST: ["admin", "editor"],
  },
  "/api/v3/transactions/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/trash": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/profiles": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/profiles/[id]": {
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/household/shares": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/person-loans": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/household/snapshots": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/household/care-costs": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/household/care-costs/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/household/child-support": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/household/child-support/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/household/child-support/[id]/payments": {
    POST: ["admin", "editor"],
  },
  "/api/v3/household/external-payments": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/household/external-payments/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/household/roommates": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/managed": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin"],
  },
  "/api/v3/managed/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
  },
  "/api/v3/managed/[id]/report": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/workspaces/split": {
    POST: ["admin"],
  },
  "/api/v3/import/batches": {
    GET: ["admin", "editor"],
  },
  "/api/v3/import/batch/[id]": {
    GET: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/import/pending": {
    GET: ["admin", "editor"],
  },
  "/api/v3/import/pending/[id]": {
    POST: ["admin", "editor"],
  },
  "/api/v3/import/profiles": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/import/accounts": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/transactions/[id]/receipts": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/receipts/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/pip/threads": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/pip/memory": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/pip/status": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/alerts": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/markets/watchlist": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/mcp/drafts": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/mcp/drafts/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
  },
  "/api/v3/inbox": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/inbox/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
  },
  "/api/v3/vault/documents": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/insurance": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/credit-scores": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/credit-scores/[id]": {
    DELETE: ["admin", "editor"],
  },
  "/api/v3/shares": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/pip/threads/[id]": {
    GET: ["admin", "editor", "viewer"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/pip/threads/[id]/messages": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/pip/threads/[id]/feedback": {
    POST: ["admin", "editor"],
  },
  "/api/v3/health/ready": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/metrics": {
    GET: ["admin"],
  },
  "/api/v3/finance360/members": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/members/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/facts": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/visibility": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/rights": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/rights/[id]": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/applications": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/applications/[id]": {
    PATCH: ["admin", "editor"],
  },
  "/api/v3/finance360/insurance": {
    GET: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/insurance/[policyId]/terms": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/finance360/insurance/[id]/terms": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
  },
  "/api/v3/finance360/claims": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/pension/fit": {
    POST: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/pension/compare": {
    POST: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/pension/fee-impact": {
    POST: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/recommendations": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/recommendations/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
  },
  "/api/v3/finance360/connections": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/connections/[id]": {
    GET: ["admin", "editor", "viewer"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/connections/[id]/sync": {
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/connections/[id]/preview": {
    POST: ["admin", "editor", "viewer"],
  },
  "/api/v3/finance360/engine-preferences": {
    GET: ["admin", "editor", "viewer"],
    PUT: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/source-bindings": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
    PATCH: ["admin", "editor"],
    DELETE: ["admin", "editor"],
  },
  "/api/v3/finance360/sync-conflicts": {
    GET: ["admin", "editor", "viewer"],
    POST: ["admin", "editor"],
  },
  "/api/v3/finance360/exports": {
    GET: ["admin"],
  },
  "/api/v3/finance360/review": {
    GET: ["admin", "editor", "viewer"],
  },
};

export function rolesForRoute(scope: string, method: string): readonly WorkspaceRole[] | undefined {
  const path = scope.startsWith("/") ? scope : `/api/${scope.replace(/^\/+/, "")}`;
  return ROUTE_ROLES[path]?.[method.toUpperCase()];
}
