import crypto from "node:crypto";
import type { ScrapeResult, ScrapedAccount, ScrapedTransaction } from "@/server/scrapers/types";
import { israelToday, utcDay } from "@/lib/dates";

/** BYOP connectors that read through the user's own provider account and token. */
export const BYOP_PROVIDERS = [
  "lunchflow",
  "simplefin",
  "monobank",
  "enablebanking",
  "akahu",
  "walutomat",
  "plaid",
  "synci",
  "moneymatter",
  "payoneer",
] as const;

export type ByopProvider = (typeof BYOP_PROVIDERS)[number];

export function isByopProvider(provider: string): provider is ByopProvider {
  return (BYOP_PROVIDERS as readonly string[]).includes(provider);
}

export const BYOP_ENDPOINTS: Record<ByopProvider, string> = {
  lunchflow: "https://api.lunchflow.app/api/v1",
  simplefin: "https://bridge.simplefin.org",
  monobank: "https://api.monobank.ua",
  enablebanking: "https://api.enablebanking.com",
  akahu: "https://api.akahu.io/v1",
  walutomat: "https://api.walutomat.pl",
  plaid: "https://production.plaid.com",
  synci: "https://api.synci.app",
  moneymatter: "https://api.moneymatter.app/api/v1",
  payoneer: "https://www.payoneer.com",
};

type FetchLike = typeof fetch;

function isoDay(date: Date): string {
  return utcDay(date);
}

function currencyOf(code: unknown): string {
  const map: Record<number, string> = {
    980: "ILS",
    840: "USD",
    978: "EUR",
    826: "GBP",
    985: "PLN",
    554: "NZD",
    756: "CHF",
    124: "CAD",
  };
  if (typeof code === "number") return map[code] ?? String(code);
  return typeof code === "string" && code.trim() ? code.trim().toUpperCase() : "ILS";
}

function tx(
  patch: Partial<ScrapedTransaction> & {
    date: string;
    amount: number;
    description: string;
    identifier: string;
  },
): ScrapedTransaction {
  return {
    type: "normal",
    identifier: patch.identifier,
    date: patch.date,
    processedDate: patch.processedDate ?? patch.date,
    originalAmount: patch.originalAmount ?? patch.amount,
    originalCurrency: patch.originalCurrency ?? "ILS",
    chargedAmount: patch.chargedAmount ?? patch.amount,
    chargedCurrency: patch.chargedCurrency,
    description: patch.description.slice(0, 200),
    memo: patch.memo,
    status: patch.status ?? "completed",
    excluded: patch.excluded,
  };
}

async function getJson(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit = {},
): Promise<unknown> {
  const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} from ${new URL(url).host}`) as Error & {
      status?: number;
    };
    error.status = response.status;
    throw error;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`Invalid JSON from ${new URL(url).host}`);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function listFrom(body: unknown, ...keys: string[]): Record<string, unknown>[] {
  const record = asRecord(body);
  for (const key of keys) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate.map(asRecord);
  }
  return asArray(body).map(asRecord);
}

async function monobank(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const token = credentials.token ?? "";
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.monobank;
  const info = asRecord(
    await getJson(fetchImpl, `${base}/personal/client-info`, { headers: { "X-Token": token } }),
  );
  const accounts = asArray(info.accounts).map(asRecord);
  const now = new Date();
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account.id ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currencyCode);
    const transactions: ScrapedTransaction[] = [];
    let from = new Date(startDate);
    // The provider limits one statement request to a 31-day window.
    let guard = 0;
    while (from.getTime() < now.getTime() && guard < 24) {
      const to = new Date(Math.min(now.getTime(), from.getTime() + 31 * 86_400_000));
      const rows = asArray(
        await getJson(
          fetchImpl,
          `${base}/personal/statement/${encodeURIComponent(id)}/${Math.floor(from.getTime() / 1000)}/${Math.floor(to.getTime() / 1000)}`,
          {
            headers: { "X-Token": token },
          },
        ),
      ).map(asRecord);
      const seen = new Set(transactions.map((item) => item.identifier));
      for (const row of rows) {
        const time =
          typeof row.time === "number" ? row.time * 1000 : Date.parse(String(row.time ?? ""));
        const date = new Date(time);
        if (Number.isNaN(date.getTime())) continue;
        const amount = (typeof row.amount === "number" ? row.amount : 0) / 100;
        const identifier = `monobank:${id}:${String(row.id ?? `${row.time}:${row.amount}`)}`;
        if (seen.has(identifier)) continue;
        seen.add(identifier);
        transactions.push(
          tx({
            identifier,
            date: isoDay(date),
            amount,
            description: String(row.description ?? ""),
            memo: row.comment === undefined ? undefined : String(row.comment),
            originalCurrency: currency,
            chargedCurrency: currency,
          }),
        );
      }
      from = new Date(to.getTime() + 1000);
      guard += 1;
    }
    out.push({
      accountNumber: `monobank:${id}`,
      balance: (typeof account.balance === "number" ? account.balance : 0) / 100,
      transactions,
    });
  }
  return out;
}

async function lunchflow(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const token = credentials.apiKey ?? "";
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.lunchflow;
  const headers = { "x-api-key": token };
  const accounts = listFrom(
    await getJson(fetchImpl, `${base}/accounts`, { headers }),
    "accounts",
    "data",
  );
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account.id ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currency);
    const rows = listFrom(
      await getJson(
        fetchImpl,
        `${base}/transactions?accountId=${encodeURIComponent(id)}&from=${isoDay(startDate)}`,
        { headers },
      ),
      "transactions",
      "data",
    );
    out.push({
      accountNumber: `lunchflow:${id}`,
      balance: typeof account.balance === "number" ? account.balance : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : null;
        const amount = typeof row.amount === "number" ? row.amount : null;
        if (!date || amount === null) return [];
        return [
          tx({
            identifier: `lunchflow:${id}:${String(row.id ?? `${date}:${amount}:${row.description ?? ""}`)}`,
            date,
            amount,
            description: String(row.description ?? row.merchant ?? ""),
            originalCurrency: currency,
            chargedCurrency: currency,
            status: row.pending === true ? "pending" : "completed",
          }),
        ];
      }),
    });
  }
  return out;
}

function resolveSimpleFinUrl(credentials: Record<string, string>): URL {
  const raw = (credentials.setupToken ?? "").trim();
  if (/^https?:\/\//i.test(raw)) return new URL(raw);
  const decoded = Buffer.from(raw, "base64").toString("utf8").trim();
  if (!/^https?:\/\//i.test(decoded))
    throw new Error("SimpleFIN token is not a setup token or access URL");
  return new URL(decoded);
}

async function simplefin(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const url = resolveSimpleFinUrl(credentials);
  const auth = Buffer.from(
    `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`,
  ).toString("base64");
  const base = `${url.origin}${url.pathname.replace(/\/$/, "")}`;
  const query = new URLSearchParams({
    "start-date": isoDay(startDate),
    "end-date": israelToday(),
    version: "2",
  });
  const body = asRecord(
    await getJson(fetchImpl, `${base}/accounts?${query.toString()}`, {
      headers: { Authorization: `Basic ${auth}` },
    }),
  );
  return asArray(body.accounts)
    .map(asRecord)
    .flatMap((account) => {
      const id = String(account.id ?? "");
      if (!id) return [];
      const currency = currencyOf(account.currency);
      return [
        {
          accountNumber: `simplefin:${id}`,
          balance: typeof account.balance === "number" ? account.balance : undefined,
          transactions: asArray(account.transactions)
            .map(asRecord)
            .flatMap((row) => {
              const date =
                typeof row.posted === "number" ? isoDay(new Date(row.posted * 1000)) : null;
              const amount = typeof row.amount === "number" ? row.amount : null;
              if (!date || amount === null) return [];
              return [
                tx({
                  identifier: `simplefin:${String(row.id ?? `${date}:${amount}`)}`,
                  date,
                  amount,
                  description: String(row.description ?? ""),
                  memo: row.memo === undefined ? undefined : String(row.memo),
                  originalCurrency: currency,
                  chargedCurrency: currency,
                  status: row.pending === true ? "pending" : "completed",
                }),
              ];
            }),
        },
      ];
    });
}

async function akahu(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const appToken = credentials.appToken ?? "";
  const userToken = credentials.userToken ?? "";
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.akahu;
  const headers = { Authorization: `Bearer ${appToken || userToken}`, "X-Akahu-Id": userToken };
  const accounts = listFrom(
    await getJson(fetchImpl, `${base}/accounts`, { headers }),
    "items",
    "accounts",
  );
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account._id ?? account.id ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currency);
    const rows = listFrom(
      await getJson(
        fetchImpl,
        `${base}/accounts/${encodeURIComponent(id)}/transactions?start=${isoDay(startDate)}`,
        { headers },
      ),
      "items",
      "transactions",
    );
    out.push({
      accountNumber: `akahu:${id}`,
      balance: typeof account.balance === "number" ? account.balance : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : null;
        const amount = typeof row.amount === "number" ? row.amount : null;
        if (!date || amount === null) return [];
        return [
          tx({
            identifier: `akahu:${String(row._id ?? row.id ?? `${date}:${amount}`)}`,
            date,
            amount,
            description: String(row.description ?? asRecord(row.merchant).value ?? ""),
            originalCurrency: currency,
            chargedCurrency: currency,
            status: row.status === "PENDING" ? "pending" : "completed",
          }),
        ];
      }),
    });
  }
  return out;
}

async function walutomat(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.walutomat;
  const headers = { "X-API-KEY": credentials.apiKey ?? "" };
  const accounts = listFrom(
    await getJson(fetchImpl, `${base}/api/v2.1.0/accounts`, { headers }),
    "accounts",
    "result",
  );
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account.id ?? account.accountId ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currency);
    const rows = listFrom(
      await getJson(
        fetchImpl,
        `${base}/api/v2.1.0/history?accountId=${encodeURIComponent(id)}&from=${isoDay(startDate)}`,
        { headers },
      ),
      "items",
      "history",
      "result",
    );
    out.push({
      accountNumber: `walutomat:${id}`,
      balance: typeof account.balance === "number" ? account.balance : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : null;
        const amount = typeof row.amount === "number" ? row.amount : null;
        if (!date || amount === null) return [];
        return [
          tx({
            identifier: `walutomat:${String(row.id ?? row.operationId ?? `${date}:${amount}`)}`,
            date,
            amount,
            description: String(row.title ?? row.description ?? ""),
            originalCurrency: currency,
            chargedCurrency: currency,
          }),
        ];
      }),
    });
  }
  return out;
}

function enableBankingJwt(appId: string, privateKeyPem: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: "enablebanking.com",
      aud: "api.enablebanking.com",
      iat: now,
      exp: now + 3600,
      app_id: appId,
    }),
  ).toString("base64url");
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(privateKeyPem.replace(/\\n/g, "\n")).toString("base64url");
  return `${unsigned}.${signature}`;
}

async function enablebanking(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.enablebanking;
  const jwt = enableBankingJwt(credentials.appId ?? "", credentials.privateKey ?? "");
  const headers = { Authorization: `Bearer ${jwt}`, Accept: "application/json" };
  const body = asRecord(await getJson(fetchImpl, `${base}/accounts`, { headers }));
  const out: ScrapedAccount[] = [];
  for (const account of asArray(body.accounts).map(asRecord)) {
    const uid = String(account.uid ?? account.id ?? "");
    if (!uid) continue;
    const rows = listFrom(
      await getJson(
        fetchImpl,
        `${base}/accounts/${encodeURIComponent(uid)}/transactions?date_from=${isoDay(startDate)}&date_to=${israelToday()}`,
        { headers },
      ),
      "transactions",
      "booked",
    );
    out.push({
      accountNumber: `enablebanking:${uid}`,
      balance:
        typeof asRecord(account.balance).amount === "number"
          ? Number(asRecord(account.balance).amount)
          : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.booking_date === "string" ? row.booking_date.slice(0, 10) : null;
        const rawAmount =
          typeof row.amount === "number"
            ? row.amount
            : Number(asRecord(row.transaction_amount).amount);
        if (!date || !Number.isFinite(rawAmount)) return [];
        const sign = String(row.credit_debit_indicator ?? "DBIT") === "CRDT" ? 1 : -1;
        const description = Array.isArray(row.remittance_information)
          ? row.remittance_information.join(" ")
          : String(row.remittance_information ?? row.entry_reference ?? "");
        return [
          tx({
            identifier: `enablebanking:${String(row.transaction_id ?? row.entry_reference ?? `${date}:${rawAmount}`)}`,
            date,
            amount: sign * Math.abs(rawAmount),
            description,
            originalCurrency: currencyOf(row.currency ?? account.currency),
            chargedCurrency: currencyOf(row.currency ?? account.currency),
          }),
        ];
      }),
    });
  }
  return out;
}

async function plaid(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.plaid;
  const auth = {
    client_id: credentials.clientId ?? "",
    secret: credentials.secret ?? "",
    access_token: credentials.accessToken ?? "",
  };
  const accountsBody = asRecord(
    await getJson(fetchImpl, `${base}/accounts/get`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(auth),
    }),
  );
  const transactionsBody = asRecord(
    await getJson(fetchImpl, `${base}/transactions/get`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...auth,
        start_date: isoDay(startDate),
        end_date: israelToday(),
        options: { count: 500 },
      }),
    }),
  );
  const byAccount = new Map<string, Record<string, unknown>[]>();
  for (const row of asArray(transactionsBody.transactions).map(asRecord)) {
    const accountId = String(row.account_id ?? "");
    byAccount.set(accountId, [...(byAccount.get(accountId) ?? []), row]);
  }
  return asArray(accountsBody.accounts)
    .map(asRecord)
    .flatMap((account) => {
      const id = String(account.account_id ?? "");
      if (!id) return [];
      const balances = asRecord(account.balances);
      const currency = currencyOf(balances.iso_currency_code ?? balances.unofficial_currency_code);
      return [
        {
          accountNumber: `plaid:${id}`,
          balance: typeof balances.current === "number" ? balances.current : undefined,
          transactions: (byAccount.get(id) ?? []).flatMap((row) => {
            const date = typeof row.date === "string" ? row.date : null;
            // Plaid signs positive amounts as spending; Penny stores spending as negative.
            const amount = typeof row.amount === "number" ? -row.amount : null;
            if (!date || amount === null) return [];
            return [
              tx({
                identifier: `plaid:${String(row.transaction_id ?? `${date}:${row.amount}`)}`,
                date,
                amount,
                description: String(row.name ?? row.merchant_name ?? ""),
                originalCurrency: currency,
                chargedCurrency: currency,
                status: row.pending === true ? "pending" : "completed",
              }),
            ];
          }),
        },
      ];
    });
}

async function synci(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.synci;
  const headers = { Authorization: `Bearer ${credentials.token ?? ""}` };
  const accounts = listFrom(
    await getJson(fetchImpl, `${base}/api/accounts`, { headers }),
    "accounts",
    "data",
  );
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account.id ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currency);
    const rows = listFrom(
      await getJson(
        fetchImpl,
        `${base}/api/transactions?accountId=${encodeURIComponent(id)}&from=${isoDay(startDate)}`,
        { headers },
      ),
      "transactions",
      "data",
    );
    out.push({
      accountNumber: `synci:${id}`,
      balance: typeof account.balance === "number" ? account.balance : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : null;
        const amount = typeof row.amount === "number" ? row.amount : null;
        if (!date || amount === null) return [];
        return [
          tx({
            identifier: `synci:${String(row.id ?? `${date}:${amount}`)}`,
            date,
            amount,
            description: String(row.description ?? row.name ?? ""),
            originalCurrency: currency,
            chargedCurrency: currency,
            status: row.pending === true ? "pending" : "completed",
          }),
        ];
      }),
    });
  }
  return out;
}

/** MoneyMatter interop is read-only: no write scope, no write endpoint. */
async function moneymatter(
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike,
): Promise<ScrapedAccount[]> {
  const base = credentials.baseUrl ?? BYOP_ENDPOINTS.moneymatter;
  const headers = {
    Authorization: `Bearer ${credentials.accessToken ?? ""}`,
    Accept: "application/json",
  };
  const unwrap = (body: unknown): unknown => {
    const record = asRecord(body);
    return "response" in record ? record.response : body;
  };
  const accounts = listFrom(
    unwrap(await getJson(fetchImpl, `${base}/accounts`, { headers })),
    "accounts",
    "items",
  );
  const out: ScrapedAccount[] = [];
  for (const account of accounts) {
    const id = String(account.id ?? "");
    if (!id) continue;
    const currency = currencyOf(account.currency);
    const rows = listFrom(
      unwrap(
        await getJson(
          fetchImpl,
          `${base}/transactions?accountId=${encodeURIComponent(id)}&from=${isoDay(startDate)}`,
          { headers },
        ),
      ),
      "transactions",
      "items",
    );
    out.push({
      accountNumber: `moneymatter:${id}`,
      balance: typeof account.balance === "number" ? account.balance : undefined,
      transactions: rows.flatMap((row) => {
        const date = typeof row.date === "string" ? row.date.slice(0, 10) : null;
        const amount = typeof row.amount === "number" ? row.amount : null;
        if (!date || amount === null) return [];
        return [
          tx({
            identifier: `moneymatter:${String(row.id ?? `${date}:${amount}`)}`,
            date,
            amount,
            description: String(row.description ?? row.name ?? ""),
            originalCurrency: currency,
            chargedCurrency: currency,
            status: row.pending === true ? "pending" : "completed",
          }),
        ];
      }),
    });
  }
  return out;
}

/**
 * Connects a BYOP provider with the user's own credentials. Each adapter returns the same
 * ScrapedAccount/ScrapedTransaction shape as the local scrapers. Errors never include the token.
 */
export async function connectByop(
  provider: ByopProvider,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: FetchLike = fetch,
): Promise<ScrapeResult> {
  if (provider === "payoneer") {
    return {
      success: false,
      accounts: [],
      errorMessage:
        "Payoneer uses the interactive browser sign-in flow (up to 15 minutes); it is not part of the headless sync path.",
      retryable: false,
    };
  }
  try {
    let accounts: ScrapedAccount[];
    switch (provider) {
      case "monobank":
        accounts = await monobank(credentials, startDate, fetchImpl);
        break;
      case "lunchflow":
        accounts = await lunchflow(credentials, startDate, fetchImpl);
        break;
      case "simplefin":
        accounts = await simplefin(credentials, startDate, fetchImpl);
        break;
      case "akahu":
        accounts = await akahu(credentials, startDate, fetchImpl);
        break;
      case "walutomat":
        accounts = await walutomat(credentials, startDate, fetchImpl);
        break;
      case "enablebanking":
        accounts = await enablebanking(credentials, startDate, fetchImpl);
        break;
      case "plaid":
        accounts = await plaid(credentials, startDate, fetchImpl);
        break;
      case "synci":
        accounts = await synci(credentials, startDate, fetchImpl);
        break;
      case "moneymatter":
        accounts = await moneymatter(credentials, startDate, fetchImpl);
        break;
    }
    return { success: true, accounts };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 200) : "BYOP provider request failed";
    const status = (error as { status?: number }).status;
    const retryable = status === 429 || (typeof status === "number" && status >= 500);
    return { success: false, accounts: [], errorMessage: `${provider}: ${message}`, retryable };
  }
}
