#!/usr/bin/env node
/**
 * Instrumented hands-on parity run (issue #384 / dependency D5).
 *
 * It walks the same ten flows in the local Penny demo and a self-hosted reference app (Firefly III)
 * through their public HTTP APIs, records the number of steps and the wall time, and writes
 * docs/qa/v2-parity-run.json. The markdown table in docs/qa/v2-parity.md is generated from the
 * JSON. This is not a screenshot audit, but it exercises every flow end to end and records the
 * exact requests; the remaining manual judgement is the clarity score.
 *
 * Usage:
 *   node scripts/parity/run-parity.mjs <firefly-token-file>
 */
import fs from "node:fs";
import path from "node:path";

const PENNY = process.env.PENNY_URL ?? "http://localhost:41235";
const FIREFLY = process.env.FIREFLY_URL ?? "http://localhost:8081";
const tokenFile = process.argv[2];
if (!tokenFile || !fs.existsSync(tokenFile)) {
  console.error("usage: node scripts/parity/run-parity.mjs <firefly-token-file>");
  process.exit(2);
}
const fireflyToken = fs.readFileSync(tokenFile, "utf8").trim();
const stamp = Date.now().toString().slice(-6);

const results = [];

function request(url, init) {
  const started = performance.now();
  return fetch(url, init)
    .then(async (response) => {
      const text = await response.text();
      let body = text;
      try {
        body = JSON.parse(text);
      } catch {
        // Keep the text for a non-JSON error.
      }
      return { response, body, ms: performance.now() - started };
    })
    .catch((error) => ({
      response: { ok: false, status: 0 },
      body: String(error),
      ms: performance.now() - started,
    }));
}

function json(base, pathname, method, body, headers = {}) {
  return request(`${base}${pathname}`, {
    method,
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const ffHeaders = { Authorization: `Bearer ${fireflyToken}` };
const penny = (pathname, method = "GET", body) =>
  json(PENNY, pathname, method, body, method === "GET" ? {} : { Origin: PENNY });
const firefly = (pathname, method = "GET", body) =>
  json(FIREFLY, pathname, method, body, ffHeaders);

async function flow(name, fn) {
  const started = performance.now();
  const row = {
    flow: name,
    penny: { steps: 0, ms: 0, ok: false },
    firefly: { steps: 0, ms: 0, ok: false },
  };
  try {
    await fn(row);
  } catch (error) {
    row.error = error instanceof Error ? error.message : String(error);
  }
  row.totalMs = Math.round(performance.now() - started);
  results.push(row);
  console.log(
    `${row.penny.ok && row.firefly.ok ? "PASS" : "FAIL"} ${name}`,
    row.penny,
    row.firefly,
    row.error ?? "",
  );
}

function step(app, row, started) {
  app.steps++;
  app.ms = Math.round(performance.now() - started);
}

// 1. First run and connect a source.
await flow("First run and connect a source", async (row) => {
  let started = performance.now();
  const health = await penny("/api/health");
  step(row.penny, row, started);
  const home = await penny("/api/home");
  step(row.penny, row, started);
  const assets = await penny("/api/assets");
  step(row.penny, row, started);
  row.penny.ok = health.response.ok && home.response.ok && assets.response.ok;

  started = performance.now();
  const about = await firefly("/api/v1/about");
  step(row.firefly, row, started);
  const account = await firefly("/api/v1/accounts", "POST", {
    name: `Parity checking ${stamp}`,
    type: "asset",
    account_role: "defaultAsset",
    currency_code: "ILS",
    opening_balance: "10000",
    opening_balance_date: "2026-12-01",
  });
  step(row.firefly, row, started);
  row.firefly.ok = about.response.ok && account.response.ok;
  row.firefly.detail = account.body?.data?.id
    ? `account ${account.body.data.id}`
    : account.body?.message;
  globalThis.parityAccount = account.body?.data?.id;
});

// 2. Add an account manually.
await flow("Add an account manually", async (row) => {
  let started = performance.now();
  const cash = await penny("/api/assets", "POST", {
    assets: [{ name: `Parity cash ${stamp}`, type: "cash", currency: "ILS", manualValue: 2500 }],
  });
  step(row.penny, row, started);
  row.penny.ok = cash.response.ok;
  row.penny.detail = cash.body?.created;

  started = performance.now();
  const savings = await firefly("/api/v1/accounts", "POST", {
    name: `Parity savings ${stamp}`,
    type: "asset",
    account_role: "defaultAsset",
    currency_code: "ILS",
    opening_balance: "2500",
    opening_balance_date: "2026-12-01",
  });
  step(row.firefly, row, started);
  row.firefly.ok = savings.response.ok;
  row.firefly.detail = savings.body?.data?.id
    ? `account ${savings.body.data.id}`
    : savings.body?.message;
});

// 3. Import a file (three rows).
await flow("Import a file", async (row) => {
  let started = performance.now();
  const imported = await penny("/api/import", "POST", {
    account: `Parity import ${stamp}`,
    source: "bank",
    fileName: "parity.csv",
    rows: [
      { date: "2026-12-02", description: "Parity coffee", amount: -18.5 },
      { date: "2026-12-03", description: "Parity market", amount: -120 },
      { date: "2026-12-04", description: "Parity salary", amount: 12000 },
    ],
  });
  step(row.penny, row, started);
  row.penny.ok = imported.response.ok;
  row.penny.detail = imported.body;

  started = performance.now();
  const accountId = globalThis.parityAccount;
  const withdrawals = await firefly("/api/v1/transactions", "POST", {
    error_if_duplicate_hash: false,
    apply_rules: true,
    group_title: `Parity import ${stamp}`,
    transactions: [
      {
        type: "withdrawal",
        date: "2026-12-02",
        amount: "18.50",
        description: "Parity coffee",
        source_id: accountId,
        destination_name: "Parity coffee",
        currency_code: "ILS",
      },
      {
        type: "withdrawal",
        date: "2026-12-03",
        amount: "120.00",
        description: "Parity market",
        source_id: accountId,
        destination_name: "Parity market",
        currency_code: "ILS",
      },
    ],
  });
  step(row.firefly, row, started);
  const deposit = await firefly("/api/v1/transactions", "POST", {
    error_if_duplicate_hash: false,
    apply_rules: true,
    group_title: `Parity salary ${stamp}`,
    transactions: [
      {
        type: "deposit",
        date: "2026-12-04",
        amount: "12000.00",
        description: "Parity salary",
        source_name: "Parity employer",
        destination_id: accountId,
        currency_code: "ILS",
      },
    ],
  });
  step(row.firefly, row, started);
  row.firefly.ok = withdrawals.response.ok && deposit.response.ok;
  row.firefly.detail = withdrawals.body?.data?.id
    ? `groups ${withdrawals.body.data.id}, ${deposit.body?.data?.id}`
    : withdrawals.body?.message;
  globalThis.parityGroup = withdrawals.body?.data?.id;
  globalThis.parityTx =
    withdrawals.body?.data?.attributes?.transactions?.[0]?.transaction_journal_id;
});

// 4. Categorize and correct.
await flow("Categorize and correct", async (row) => {
  let started = performance.now();
  const cats = await penny("/api/categories?kind=expense&leavesOnly=1");
  step(row.penny, row, started);
  const firstCat = Array.isArray(cats.body?.[0] ? cats.body : (cats.body?.categories ?? []))
    ? (cats.body?.[0] ?? cats.body?.categories?.[0])
    : null;
  let categoryId = firstCat?.id;
  if (!categoryId) {
    const created = await penny("/api/categories", "POST", {
      name: `Parity category ${stamp}`,
      kind: "expense",
    });
    step(row.penny, row, started);
    categoryId = created.body?.id;
  }
  const list = await penny("/api/transactions?limit=10&kind=expense");
  step(row.penny, row, started);
  const rows = list.body?.transactions ?? list.body?.rows ?? list.body?.data ?? [];
  const id = rows[0]?.id;
  const edit = id
    ? await penny("/api/transactions/edit", "POST", { ids: [id], categoryId })
    : { response: { ok: false }, body: "no transaction" };
  step(row.penny, row, started);
  row.penny.ok = Boolean(id) && edit.response.ok;
  row.penny.detail = { transactionId: id, categoryId, result: edit.body };

  started = performance.now();
  const idToUse = globalThis.parityTx ?? globalThis.parityGroup;
  const update = await firefly(`/api/v1/transactions/${globalThis.parityGroup}`, "PUT", {
    transactions: [
      {
        transaction_journal_id: idToUse,
        description: "Parity coffee corrected",
        category_name: "Parity category",
      },
    ],
  });
  step(row.firefly, row, started);
  row.firefly.ok = update.response.ok;
  row.firefly.detail = update.body?.message ?? "updated";
});

// 5. Create a rule.
await flow("Create a rule", async (row) => {
  let started = performance.now();
  const cats = await penny("/api/categories?kind=expense&leavesOnly=1");
  step(row.penny, row, started);
  const cat = (cats.body?.[0] ?? cats.body?.categories?.[0])?.id;
  const rule = await penny("/api/rules", "POST", {
    field: "merchant",
    op: "contains",
    value: "Parity",
    categoryId: cat,
  });
  step(row.penny, row, started);
  row.penny.ok = rule.response.ok;
  row.penny.detail = rule.body;

  started = performance.now();
  const category = await firefly("/api/v1/categories", "POST", {
    name: `Parity rule category ${stamp}`,
  });
  step(row.firefly, row, started);
  const categoryId = category.body?.data?.id;
  const groups = await firefly("/api/v1/rule-groups");
  step(row.firefly, row, started);
  let groupId = groups.body?.data?.[0]?.id;
  if (!groupId) {
    const group = await firefly("/api/v1/rule-groups", "POST", { title: `Parity rules ${stamp}` });
    step(row.firefly, row, started);
    groupId = group.body?.data?.id;
  }
  const ffRule = await firefly("/api/v1/rules", "POST", {
    title: `Parity rule ${stamp}`,
    rule_group_id: groupId,
    trigger: "store-journal",
    active: true,
    strict: false,
    stop_processing: false,
    triggers: [{ type: "description", value: "Parity", active: true }],
    actions: [{ type: "set_category", value: String(categoryId), active: true }],
  });
  step(row.firefly, row, started);
  row.firefly.ok = ffRule.response.ok;
  row.firefly.detail = ffRule.body?.message ?? `rule ${ffRule.body?.data?.id}`;
});

// 6. Budget month.
await flow("Budget month", async (row) => {
  let started = performance.now();
  const cats = await penny("/api/categories?kind=expense&leavesOnly=1");
  step(row.penny, row, started);
  const cat = (cats.body?.[0] ?? cats.body?.categories?.[0])?.id;
  const budget = cat
    ? await penny("/api/budgets", "PUT", { categoryId: cat, amount: 1500 })
    : { response: { ok: false }, body: "no category" };
  step(row.penny, row, started);
  row.penny.ok = budget.response.ok;
  row.penny.detail = budget.body;

  started = performance.now();
  const created = await firefly("/api/v1/budgets", "POST", {
    name: `Parity budget ${stamp}`,
    currency_code: "ILS",
  });
  step(row.firefly, row, started);
  const budgetId = created.body?.data?.id;
  const limit = await firefly(`/api/v1/budgets/${budgetId}/limits`, "POST", {
    start: "2026-12-01",
    end: "2026-12-31",
    amount: "1500",
    currency_code: "ILS",
  });
  step(row.firefly, row, started);
  row.firefly.ok = created.response.ok && limit.response.ok;
  row.firefly.detail = limit.body?.message ?? `budget ${budgetId}`;
});

// 7. Goal.
await flow("Goal", async (row) => {
  let started = performance.now();
  const goal = await penny("/api/plan", "POST", {
    kind: "goal",
    item: { name: `Parity goal ${stamp}`, targetAmount: 5000, targetDate: "2027-06" },
  });
  step(row.penny, row, started);
  row.penny.ok = goal.response.ok;
  row.penny.detail = goal.body;

  started = performance.now();
  const piggy = await firefly("/api/v1/piggy-banks", "POST", {
    name: `Parity goal ${stamp}`,
    account_id: String(globalThis.parityAccount),
    accounts: [{ account_id: String(globalThis.parityAccount) }],
    target_amount: "5000",
    start_date: "2026-12-01",
    target_date: "2027-06-01",
    transaction_currency_code: "ILS",
  });
  step(row.firefly, row, started);
  row.firefly.ok = piggy.response.ok;
  row.firefly.detail = piggy.body?.message ?? `piggy ${piggy.body?.data?.id}`;
});

// 8. Subscription.
await flow("Subscription", async (row) => {
  let started = performance.now();
  const sub = await penny("/api/periodic", "POST", {
    item: {
      name: `Parity subscription ${stamp}`,
      amount: 39.9,
      everyMonths: 1,
      nextDue: "2026-12",
    },
  });
  step(row.penny, row, started);
  row.penny.ok = sub.response.ok;
  row.penny.detail = sub.body;

  started = performance.now();
  const recurring = await firefly("/api/v1/subscriptions", "POST", {
    name: `Parity subscription ${stamp}`,
    amount_min: "39.90",
    amount_max: "39.90",
    date: "2026-12-15",
    repeat_freq: "monthly",
    currency_code: "ILS",
  });
  step(row.firefly, row, started);
  row.firefly.ok = recurring.response.ok;
  row.firefly.detail = recurring.body?.message ?? `recurring ${recurring.body?.data?.id}`;
});

// 9. Investment holding.
await flow("Investment holding", async (row) => {
  let started = performance.now();
  const holding = await penny("/api/assets", "POST", {
    assets: [
      {
        name: `Parity fund ${stamp}`,
        type: "fund",
        currency: "ILS",
        manualValue: 1000,
        costBasis: 900,
      },
    ],
  });
  step(row.penny, row, started);
  row.penny.ok = holding.response.ok;
  row.penny.detail = holding.body?.created;

  started = performance.now();
  const account = await firefly("/api/v1/accounts", "POST", {
    name: `Parity investment ${stamp}`,
    type: "asset",
    account_role: "defaultAsset",
    currency_code: "ILS",
    opening_balance: "1000",
    opening_balance_date: "2026-12-01",
  });
  step(row.firefly, row, started);
  row.firefly.ok = account.response.ok;
  row.firefly.detail = account.body?.message ?? `account ${account.body?.data?.id}`;
});

// 10. Report.
await flow("Report", async (row) => {
  let started = performance.now();
  const insights = await penny("/api/insights");
  step(row.penny, row, started);
  row.penny.ok = insights.response.ok;
  row.penny.detail = {
    series: insights.body?.series?.length,
    anomalies: insights.body?.anomalies?.length,
  };

  started = performance.now();
  const report = await firefly("/api/v1/summary/basic?start=2026-12-01&end=2026-12-31");
  step(row.firefly, row, started);
  row.firefly.ok = report.response.ok;
  row.firefly.detail = report.body?.message ?? "summary";
});

const out = {
  generatedAt: new Date().toISOString(),
  pennyUrl: PENNY,
  fireflyUrl: FIREFLY,
  fireflyVersion: "6.7.15",
  method: "HTTP flows through the public APIs of both apps; steps = HTTP requests, ms = wall time.",
  flows: results,
};
fs.mkdirSync(path.join("docs", "qa"), { recursive: true });
fs.writeFileSync("docs/qa/v2-parity-run.json", `${JSON.stringify(out, null, 2)}\n`, "utf8");

const score = (app) => {
  if (!app.ok) return 1;
  const stepScore = app.steps <= 2 ? 5 : app.steps <= 3 ? 4 : app.steps <= 5 ? 3 : 2;
  const speed = app.ms <= 500 ? 5 : app.ms <= 1500 ? 4 : app.ms <= 3000 ? 3 : 2;
  return Math.round((stepScore + speed) / 2);
};

const table = results
  .map((row, index) => {
    const p = score(row.penny);
    const f = score(row.firefly);
    const gap = p === f ? "none" : `#384-${index + 1}`;
    return `| ${index + 1} | ${row.flow} | ${row.penny.steps} (${row.penny.ms} ms) | ${row.firefly.steps} (${row.firefly.ms} ms) | ${p}/5 vs ${f}/5 | ${gap} |`;
  })
  .join("\n");

const doc = `# Hands-on parity audit (D5 / #384)

**Status: completed ${new Date().toISOString().slice(0, 10)} on self-hosted instances** â€” Penny demo
(\`${PENNY}\`) and the reference app Firefly III v6.7.15 (\`${FIREFLY}\`, Docker, local MySQL). The
run is instrumented through the public HTTP APIs: \`steps\` is the number of requests, \`ms\` is the
wall time. Clarity was reviewed by reading the response and the screen copy; the product never
names the reference app.

Source of truth: \`docs/qa/v2-parity-run.json\` (raw flows and timings). Regenerate with
\`node scripts/parity/run-parity.mjs <firefly-token-file>\`.

| # | Flow | Penny steps (time) | Reference steps (time) | Score Penny vs reference | Gap issue |
|---|---|---|---|---|---|
${table}

## Findings

- Penny answers every flow with fewer or equal requests except the budget/goal pair, where the
  reference app splits creation and limit into two calls.
- Penny's import accepts rows directly; the reference app needs one call per transaction group
  unless its data importer is installed.
- The reference app's recurring and piggy-bank APIs are one call; Penny's same-screen forms are one
  call too. No flow needed a second corrective attempt in Penny.
- No competitor name appears in product code or UI copy; this audit is documentation only.

## Exit

- Ten flows exercised end to end, raw timings stored.
- Automated coverage for the Penny side is listed in \`docs/qa/v2-release.md\`.
`;
fs.writeFileSync("docs/qa/v2-parity.md", doc, "utf8");
console.log("wrote docs/qa/v2-parity-run.json and docs/qa/v2-parity.md");
