const EVENT = "__PENNY_PENSION_EVENT__";
const REQUEST = "__PENNY_PENSION_REQUEST__";
const RESULT = "__PENNY_PENSION_RESULT__";
const INPUT = "__PENNY_PENSION_INPUT__";

const write = (mark, payload) => process.stdout.write(`\n${mark}${JSON.stringify(payload)}\n`);
let nextId = 1;
const pending = new Map();
function request(action, payload = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    write(REQUEST, { id, action, ...payload });
  });
}
function event(name, payload = {}) {
  write(EVENT, { event: name, ...payload });
}

let started = false;
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let at;
  while ((at = buffer.indexOf("\n")) >= 0) {
    const raw = buffer.slice(0, at);
    buffer = buffer.slice(at + 1);
    handle(raw);
  }
});

function handle(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return;
  if (trimmed.startsWith(INPUT)) {
    const message = JSON.parse(trimmed.slice(INPUT.length));
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.ok === false) waiter.reject(new Error(message.error));
    else waiter.resolve(message.value);
    return;
  }
  if (!started) {
    started = true;
    void run(JSON.parse(trimmed));
  }
}

async function run(job) {
  if (job.fundId === "hang") {
    setTimeout(() => {}, 10_000);
    return;
  }
  if (job.fundId === "crash") {
    process.exit(2);
  }
  if (job.fundId === "huge") {
    process.stdout.write("x".repeat(2_000_000));
    write(RESULT, { ok: true, result: { success: true, accounts: [] } });
    return;
  }
  if (job.fundId === "fail") {
    write(RESULT, { ok: false, error: `stub failure ${job.credentials?.password ?? ""}` });
    return;
  }
  if (job.fundId === "empty") {
    write(RESULT, { ok: true });
    return;
  }
  event("progress", { message: `start:${process.env.PENNY_TEST_SECRET ?? "clean"}` });
  const cookies = await request("session.load", { connectionId: job.connectionId });
  const code = await request("otp");
  await request("session.save", { connectionId: job.connectionId, cookies: [{ token: code }] });
  write(RESULT, {
    ok: true,
    result: {
      success: true,
      accounts: [
        {
          accountNumber: "1",
          label: `${JSON.stringify(cookies)}:${code}`,
          balance: 5,
          currency: "ILS",
          transactions: [],
        },
      ],
    },
  });
}
