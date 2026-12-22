/**
 * The isolated pension scraper process.
 *
 * Started by `src/server/pension/isolate.ts` with the resolver in `scripts/scrapers/ts-resolve.mjs`
 * and `--experimental-transform-types`. The job arrives as JSON on stdin, credentials never travel
 * through argv or the environment, and only marked lines on stdout are protocol messages. The
 * child asks the parent for OTP codes and session cookies over the same line channel, so the
 * browser and third-party scraper packages never share the server process or its secrets.
 */
console.log = (...args) => console.error(...args);

const EVENT = "__PENNY_PENSION_EVENT__";
const REQUEST = "__PENNY_PENSION_REQUEST__";
const RESULT = "__PENNY_PENSION_RESULT__";
const INPUT = "__PENNY_PENSION_INPUT__";

function line(mark, payload) {
  process.stdout.write(`\n${mark}${JSON.stringify(payload)}\n`);
}

let nextId = 1;
const pending = new Map();

function request(action, payload = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    line(REQUEST, { id, action, ...payload });
  });
}

function event(name, payload = {}) {
  line(EVENT, { event: name, ...payload });
}

let job = null;
let started = false;

async function runJob(job) {
  const mod = await import("@/server/pension/scrape");
  const args = {
    fundId: job.fundId,
    credentials: job.credentials ?? {},
    connectionId: job.connectionId ?? "",
    session: {
      load: (connectionId) => request("session.load", { connectionId }),
      save: (connectionId, cookies) =>
        request("session.save", { connectionId, cookies: cookies ?? [] }),
    },
    onProgress: (message) => event("progress", { message }),
    onOtpNeeded: () => request("otp"),
  };
  const outcome = await mod.scrapePensionInProcess(job.fundId, args);
  line(RESULT, { ok: true, result: outcome });
}

function handleLine(raw) {
  const text = raw.trim();
  if (!text) return;
  const atInput = text.startsWith(INPUT);
  let payload;
  try {
    payload = JSON.parse(atInput ? text.slice(INPUT.length) : text);
  } catch {
    return;
  }
  if (!started) {
    started = true;
    job = payload;
    runJob(job).catch((error) => {
      line(RESULT, {
        ok: false,
        error: error instanceof Error ? error.message : "The isolated pension scraper failed.",
        retryable: true,
      });
    });
    return;
  }
  if (atInput && payload && typeof payload.id === "number") {
    const waiter = pending.get(payload.id);
    if (!waiter) return;
    pending.delete(payload.id);
    if (payload.ok === false) waiter.reject(new Error(payload.error ?? "Parent request failed."));
    else waiter.resolve(payload.value);
  }
}

if (process.argv.includes("--probe")) {
  import("@/server/pension/scrape")
    .then(() => line(RESULT, { ok: true, probe: true }))
    .catch((error) => {
      line(RESULT, {
        ok: false,
        error: error instanceof Error ? error.message : "The isolated pension scraper failed.",
        retryable: true,
      });
      process.exitCode = 1;
    });
} else {
  let buffer = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => {
    buffer += chunk;
    let at;
    while ((at = buffer.indexOf("\n")) >= 0) {
      const raw = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      handleLine(raw);
    }
  });
  process.stdin.on("end", () => {
    if (buffer.trim()) handleLine(buffer);
  });
}

process.on("unhandledRejection", (error) => {
  line(RESULT, {
    ok: false,
    error: error instanceof Error ? error.message : "The isolated pension scraper rejected.",
    retryable: true,
  });
  process.exitCode = 1;
});
