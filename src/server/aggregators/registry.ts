import "server-only";

/**
 * The provider registry is the one place that says what a source is, how it authenticates, what it
 * costs and whether it is usable at all. A new provider is a registry row plus an adapter; the sync
 * pipeline must not learn provider names.
 */
type AggregatorStatus = "available" | "partnership" | "unsupported";
type AggregatorAuth = "oauth" | "jwt" | "api_key" | "mcp" | "none";
type AggregatorKind = "bank" | "broker" | "crypto" | "payments";

export interface AggregatorDescriptor {
  id: string;
  name: string;
  kind: AggregatorKind;
  auth: AggregatorAuth;
  status: AggregatorStatus;
  /** How Penny reads it: a personal API, an imported file, or both. */
  readMode: "api" | "file" | "both";
  /** Usable in 1.0 but not yet out of beta. */
  beta: boolean;
  /** Why it is not available, shown verbatim in docs. */
  note?: string;
  /** Translation key under settings.aggregators.notes for the UI copy. */
  noteKey?: string;
  docsUrl?: string;
  endpoints?: string[];
  rateLimit?: { perHour?: number; perDay?: number };
  tokenLifetimeDays?: number;
  scopes?: string[];
  /** Import files always remain available when a source has no personal API. */
  importOnly?: boolean;
}

export const AGGREGATOR_REGISTRY: readonly AggregatorDescriptor[] = [
  {
    id: "financy",
    name: "Financy / Open-Finance.ai",
    kind: "bank",
    auth: "oauth",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://docs-financy.open-finance.ai/docs/getting-started",
    endpoints: ["/v2/connections", "/v2/data/accounts", "/v2/data/transactions"],
    note: "Read-only. Connections are created in Financy; a paid plan is required.",
    noteKey: "financy",
  },
  {
    id: "moneytor",
    name: "Moneytor",
    kind: "bank",
    auth: "jwt",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://app.moneytor.co.il/docs",
    endpoints: [
      "/api/v1/assetWorth",
      "/api/v1/assets",
      "/api/v1/transactions",
      "/api/v1/insurance",
    ],
    rateLimit: { perHour: 30, perDay: 300 },
    tokenLifetimeDays: 180,
    note: "Premium API token; one token per workspace.",
    noteKey: "moneytor",
  },
  {
    id: "shavve",
    name: "Shavve",
    kind: "bank",
    auth: "mcp",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://www.shavve.io/en/ai-assistant",
    endpoints: ["get_net_worth", "get_transactions", "get_recurring", "get_forecast"],
    note: "Read-only MCP tools. Summary-only until the provider exposes raw accounts.",
    noteKey: "shavve",
  },
  {
    id: "paypal",
    name: "PayPal",
    kind: "payments",
    auth: "oauth",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://developer.paypal.com/api/rest/",
    endpoints: ["/v1/oauth2/token", "/v1/reporting/transactions", "/v1/reporting/balances"],
    tokenLifetimeDays: 1,
    note: "Read-only Transaction Search and Balances.",
    noteKey: "paypal",
  },
  {
    id: "ibkr",
    name: "Interactive Brokers",
    kind: "broker",
    auth: "api_key",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://www.interactivebrokers.com/en/trading/flex-queries.php",
    endpoints: ["FlexWebService/SendRequest", "FlexWebService/GetStatement"],
    note: "Flex token and query only; no password.",
    noteKey: "ibkr",
  },
  {
    id: "crypto",
    name: "Crypto exchanges",
    kind: "crypto",
    auth: "api_key",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://docs.cdp.coinbase.com/",
    endpoints: ["Coinbase", "Binance", "Kraken"],
    note: "Read-only keys only. A key with withdrawal permission is rejected.",
    noteKey: "crypto",
  },
  {
    id: "feezback",
    name: "Feezback",
    kind: "bank",
    auth: "oauth",
    status: "partnership",
    readMode: "file",
    beta: true,
    importOnly: true,
    docsUrl: "https://docs.feezback.com/docs/introduction-to-open-banking-data",
    note: "B2B aggregator; a partnership and licence are required.",
    noteKey: "feezback",
  },
  {
    id: "finanda",
    name: "Finanda / MyFinanda",
    kind: "bank",
    auth: "oauth",
    status: "partnership",
    readMode: "file",
    beta: true,
    importOnly: true,
    docsUrl: "https://docs.finanda.com",
    note: "B2B aggregator; a partnership and licence are required.",
    noteKey: "finanda",
  },
  {
    id: "riseup",
    name: "RiseUp",
    kind: "bank",
    auth: "api_key",
    status: "available",
    readMode: "api",
    beta: true,
    docsUrl: "https://github.com/riseup-oss/mcp",
    endpoints: ["/api/external/transactions"],
    rateLimit: { perHour: 3600, perDay: 1000 },
    tokenLifetimeDays: 30,
    scopes: ["budget:read"],
    note: "Read-only through your own Personal Access Token (30 days, 60/min, 1000/day). Budget scope reads transactions; not a partnership or endorsement.",
    noteKey: "riseup",
  },
  {
    id: "familybiz",
    name: "FamilyBiz",
    kind: "bank",
    auth: "none",
    status: "partnership",
    readMode: "file",
    beta: true,
    importOnly: true,
    docsUrl: "https://www.familybiz.co.il/",
    note: "No personal API found; export/import now, direct connection only by B2B contract.",
    noteKey: "familybiz",
  },
] as const;

export function availableAggregators(): AggregatorDescriptor[] {
  return AGGREGATOR_REGISTRY.filter((provider) => provider.status === "available");
}

export function partnershipAggregators(): AggregatorDescriptor[] {
  return AGGREGATOR_REGISTRY.filter((provider) => provider.status === "partnership");
}
