import "server-only";
import { SYNC_ERRORS } from "@/lib/sync-errors";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { BankProvider } from "@/lib/types";
import { logEvent } from "@/server/lib/log";
import { scrapeBank } from "./index";
import type { ScrapeResult } from "./types";

export type ScraperIsolationMode = "off" | "on" | "required";

/** `on` is the default: isolate, but keep syncing if the runtime cannot start the worker. */
export function scraperIsolationMode(
  raw = process.env.PENNY_SCRAPER_ISOLATION,
): ScraperIsolationMode {
  return raw === "off" || raw === "required" ? raw : "on";
}

interface SmsChannel {
  active?: () => boolean;
  remember?: (token: string) => boolean;
  signal: AbortSignal;
  ask: (step: number, worker: AbortSignal) => Promise<string>;
}

export interface ScrapeJob {
  hapoalimSms?: SmsChannel;
  workspaceId: number;
  provider: BankProvider;
  credentials: Record<string, string>;
  startDate: Date;
  manualTwoFactor?: boolean;
  /** The workspace's `scraper_show_browser` value, read by the caller. */
  workspaceShowBrowser?: boolean;
  /** Aborting kills the isolated worker (and its Chromium tree) or terminates the in-process browser. */
  signal?: AbortSignal;
}

const MARK = "__PENNY_SCRAPER_RESULT__";
const ROOT = process.cwd();
const DEFAULT_MAX_OUTPUT = 32 * 1024 * 1024;
const STDERR_KEEP = 4096;

function workerPath(): string {
  return (
    process.env.PENNY_SCRAPER_WORKER ?? path.join(ROOT, "src", "server", "scrapers", "worker.mjs")
  );
}
function loaderPath(): string {
  return path.join(ROOT, "scripts", "scrapers", "ts-resolve.mjs");
}

interface ChildOutcome {
  payload: {
    ok: boolean;
    result?: ScrapeResult;
    error?: string;
    retryable?: boolean;
    probe?: boolean;
  } | null;
  stderr: string;
  code: number | null;
  timedOut: boolean;
  overflow: boolean;
  aborted?: boolean;
}

function timeoutFor(manualTwoFactor: boolean): number {
  const raw = Number(process.env.PENNY_SCRAPER_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 100) return Math.min(raw, 1_200_000);
  return manualTwoFactor ? 600_000 : 300_000;
}

function maxOutput(): number {
  const raw = Number(process.env.PENNY_SCRAPER_MAX_OUTPUT);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 256 * 1024 * 1024) : DEFAULT_MAX_OUTPUT;
}

// The child runs third-party scraper code, so it sees the environment it needs, not the app's
// secrets (AI keys, bot token, session salt). Credentials arrive on stdin.
const CHILD_ENV = [
  "PATH",
  "Path",
  "HOME",
  "USERPROFILE",
  "SystemRoot",
  "WINDIR",
  "TEMP",
  "TMP",
  "TMPDIR",
  "LOCALAPPDATA",
  "APPDATA",
  "PUPPETEER_EXECUTABLE_PATH",
  "PUPPETEER_SKIP_DOWNLOAD",
  "PUPPETEER_CACHE_DIR",
  "PENNY_DATA_DIR",
  "PENNY_SCRAPER_ISOLATION",
  "PENNY_DISABLE_CHROMIUM_SANDBOX",
  "NODE_ENV",
  "TZ",
  "LANG",
  "LC_ALL",
  "DISPLAY",
  "XDG_RUNTIME_DIR",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "SSL_CERT_FILE",
  "NODE_EXTRA_CA_CERTS",
];

function childEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of CHILD_ENV) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return env;
}

function supportsTransformTypes(): boolean {
  const [major, minor] = process.versions.node.split(".").map(Number);
  return major > 22 || (major === 22 && minor >= 7);
}

function killTree(child: ReturnType<typeof spawn>): void {
  if (!child.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    // The worker leads its own process group (detached below), so this also ends its Chromium.
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}

function parsePayload(stdout: string): ChildOutcome["payload"] {
  const at = stdout.lastIndexOf(MARK);
  if (at < 0) return null;
  const line = stdout.slice(at + MARK.length).split(/\r?\n/, 1)[0];
  if (!line) return null;
  try {
    return JSON.parse(line) as ChildOutcome["payload"];
  } catch {
    return null;
  }
}

/** One child run with a wall clock, an output cap and a process-tree kill. */
function runChild(
  input: string,
  extraArgs: string[],
  timeoutMs: number,
  signal?: AbortSignal,
  sms?: SmsChannel,
): Promise<ChildOutcome> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({
        payload: null,
        stderr: "",
        code: null,
        timedOut: false,
        overflow: false,
        aborted: true,
      });
      return;
    }
    const args = [
      "--max-old-space-size=768",
      "--experimental-transform-types",
      "--experimental-loader",
      pathToFileURL(loaderPath()).href,
      "--no-warnings",
      workerPath(),
      ...extraArgs,
    ];
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: childEnv() as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "pipe", ...(sms ? ["ipc" as const] : [])],
      windowsHide: true,
      // A process group of its own on POSIX, so killTree can end Chromium with the worker.
      detached: process.platform !== "win32",
    });

    if (!child.stdin || !child.stdout || !child.stderr) {
      killTree(child);
      resolve({ payload: null, stderr: "", code: null, timedOut: false, overflow: false });
      return;
    }
    const worker = new AbortController();
    let stdout = "";
    let stderr = "";
    let device: string | undefined;
    let settled = false;
    const finish = (outcome: ChildOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      sms?.signal.removeEventListener("abort", cancel);
      worker.abort();
      resolve(outcome);
    };
    const onAbort = () => {
      killTree(child);
      finish({
        payload: null,
        stderr,
        code: null,
        timedOut: false,
        overflow: false,
        aborted: true,
      });
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => {
      killTree(child);
      finish({ payload: null, stderr, code: null, timedOut: true, overflow: false });
    }, timeoutMs);

    const cancel = () => {
      if (settled) return;
      killTree(child);
      finish({ payload: null, stderr: "", code: null, timedOut: false, overflow: false });
    };
    if (sms) {
      let step = 0;
      let waiting = false;
      sms.signal.addEventListener("abort", cancel, { once: true });
      if (sms.signal.aborted) return cancel();
      child.on("message", (msg) => {
        if (settled) return;
        if (typeof msg === "object" && msg && "type" in msg && msg.type === "hapoalim-device") {
          if (
            !sms.remember ||
            waiting ||
            device ||
            !("token" in msg) ||
            typeof msg.token !== "string" ||
            msg.token.length > 16384 ||
            !/^v1\.[a-zA-Z0-9_-]+$/.test(msg.token)
          )
            return cancel();
          device = msg.token;
          return;
        }
        if (msg !== "hapoalim-sms" || waiting || ++step > 2) return cancel();
        waiting = true;
        void sms
          .ask(step, worker.signal)
          .then((code) => {
            if (settled) return;
            if (!child.connected) return cancel();
            waiting = false;
            child.send({ code }, (error: Error | null) => {
              if (error) cancel();
            });
          })
          .catch(cancel);
      });
    }
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (stdout.length > maxOutput()) {
        killTree(child);
        finish({ payload: null, stderr, code: null, timedOut: false, overflow: true });
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_KEEP);
    });
    child.on("error", (error) => {
      finish({
        payload: { ok: false, error: error.message, retryable: true },
        stderr,
        code: null,
        timedOut: false,
        overflow: false,
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      const payload = parsePayload(stdout);
      if (sms && code === 0 && payload?.ok && payload.result) {
        try {
          if (sms.signal.aborted || sms.active?.() === false || (device && !sms.remember?.(device)))
            return cancel();
        } catch {
          return cancel();
        }
      }
      finish({
        payload,
        stderr,
        code,
        timedOut: false,
        overflow: false,
      });
    });

    child.stdin.on("error", cancel);
    child.stdin.end(input);
  });
}

function failure(errorMessage: string, retryable: boolean): ScrapeResult {
  return { success: false, accounts: [], errorMessage, retryable };
}

let warned = false;
function warnFallback(reason: string): void {
  if (warned) return;
  warned = true;
  const message = `Scraper isolation unavailable, using the in-process scraper: ${reason}`;
  console.warn(`[scraper] ${message}`);
  try {
    logEvent("scraper.isolation.fallback", { reason });
  } catch {
    // Logging must never change the sync result.
  }
}

async function inProcess(job: ScrapeJob): Promise<ScrapeResult> {
  // The non-SMS browser connector must not receive device state.
  const credentials =
    job.provider === "hapoalim"
      ? { userCode: job.credentials.userCode, password: job.credentials.password }
      : job.credentials;
  return scrapeBank(job.workspaceId, job.provider, credentials, job.startDate, {
    manualTwoFactor: job.manualTwoFactor,
    workspaceShowBrowser: job.workspaceShowBrowser,
    signal: job.signal,
  });
}

function jobJson(job: ScrapeJob): string {
  return JSON.stringify({
    workspaceId: job.workspaceId,
    provider: job.provider,
    credentials:
      job.provider === "hapoalim"
        ? {
            userCode: job.credentials.userCode,
            password: job.credentials.password,
            ...(job.hapoalimSms?.remember && job.credentials.otpLongTermToken
              ? { otpLongTermToken: job.credentials.otpLongTermToken }
              : {}),
          }
        : job.credentials,
    ...(job.hapoalimSms?.remember ? { rememberDevice: true } : {}),
    startDate: job.startDate.toISOString(),
    ...(job.hapoalimSms ? { hapoalimSms: true } : {}),
    manualTwoFactor: job.manualTwoFactor === true,
    workspaceShowBrowser: job.workspaceShowBrowser === true,
  });
}

/**
 * Runs `scrapeBank` in a separate Node process with a heap cap, a wall clock and an output cap.
 * The credentials travel on stdin; the process is killed with its Chromium children on timeout or
 * when it writes too much. `PENNY_SCRAPER_ISOLATION=required` fails closed; the default `on` falls
 * back in-process (with a one-time warning) so an unsupported runtime cannot stop every sync.
 */
export async function scrapeBankIsolated(job: ScrapeJob): Promise<ScrapeResult> {
  const mode = scraperIsolationMode();
  if (job.hapoalimSms) {
    const unavailable = failure(SYNC_ERRORS.hapoalimStopped, false);
    if (
      job.provider !== "hapoalim" ||
      !job.manualTwoFactor ||
      mode === "off" ||
      !supportsTransformTypes() ||
      job.hapoalimSms.signal.aborted
    )
      return unavailable;
    const outcome = await runChild(
      jobJson(job),
      [],
      Math.min(350_000, timeoutFor(true)),
      job.signal,
      job.hapoalimSms,
    );
    if (outcome.timedOut) return failure(SYNC_ERRORS.timeout, false);
    return outcome.code === 0 && outcome.payload?.ok && outcome.payload.result
      ? outcome.payload.result
      : unavailable;
  }
  if (mode === "off") return inProcess(job);
  /* v8 ignore next 6 -- Node-version guard; the Linux image and the device matrix cover the old runtime */
  if (!supportsTransformTypes()) {
    if (mode === "required")
      throw new Error("Scraper isolation requires Node 22.7 or newer transform-types support.");
    warnFallback("Node runtime is older than 22.7");
    return inProcess(job);
  }
  if (
    !fs.existsSync(/*turbopackIgnore: true*/ workerPath()) ||
    !fs.existsSync(/*turbopackIgnore: true*/ loaderPath())
  ) {
    if (mode === "required") throw new Error("Scraper isolation worker or loader is missing.");
    warnFallback("worker or loader file is missing");
    return inProcess(job);
  }

  const outcome = await runChild(
    jobJson(job),
    [],
    timeoutFor(job.manualTwoFactor === true),
    job.signal,
  );
  if (outcome.aborted) return failure("The isolated scraper was cancelled.", true);
  if (outcome.timedOut) {
    return failure("The isolated scraper did not finish in time.", true);
  }
  if (outcome.overflow) {
    return failure("The isolated scraper returned more data than allowed.", true);
  }
  if (!outcome.payload) {
    const detail = outcome.stderr
      ? ` The isolated scraper stopped with: ${outcome.stderr.trim().slice(0, 500)}`
      : "";
    return failure(`The isolated scraper did not return a result.${detail}`, true);
  }
  if (outcome.payload.ok === false) {
    return failure(
      outcome.payload.error ?? "The isolated scraper failed.",
      outcome.payload.retryable === true,
    );
  }
  if (!outcome.payload.result) {
    return failure("The isolated scraper returned an empty result.", true);
  }
  return outcome.payload.result;
}

/** A smoke check for diagnostics and tests: can the worker import the scraper graph? */
export async function probeScraperWorker(): Promise<boolean> {
  if (
    !supportsTransformTypes() ||
    !fs.existsSync(/*turbopackIgnore: true*/ workerPath()) ||
    !fs.existsSync(/*turbopackIgnore: true*/ loaderPath())
  )
    return false;
  const outcome = await runChild("", ["--probe"], 30_000);
  return outcome.payload?.ok === true && outcome.payload.probe === true;
}
