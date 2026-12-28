const MARK = "__PENNY_SCRAPER_RESULT__";
const reply = (payload) => process.stdout.write(`\n${MARK}${JSON.stringify(payload)}\n`);

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

let job = {};
try {
  job = JSON.parse(input || "{}");
} catch {
  reply({ ok: false, error: "bad job", retryable: false });
  process.exit(0);
}

if (job.provider === "env") {
  const warning = process.env.PENNY_DISABLE_CHROMIUM_SANDBOX ?? "unset";
  reply({ ok: true, result: { success: !process.env.PRIVATE_CANARY, accounts: [], warning } });
} else if (job.provider === "hang") {
  setTimeout(() => {}, 10_000);
} else if (job.provider === "crash") {
  process.exit(2);
} else if (job.provider === "huge") {
  process.stdout.write("x".repeat(2_000_000));
  reply({ ok: true, result: { success: true, accounts: [] } });
} else if (job.provider === "fail") {
  reply({ ok: false, error: "stub failure", retryable: true });
} else {
  reply({
    ok: true,
    result: {
      success: true,
      accounts: [{ accountNumber: "1", balance: 5, transactions: [] }],
      warning: "stub",
    },
  });
}
