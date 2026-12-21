import "server-only";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { PensionCredentials, PensionFund } from "@/lib/pension";
import { logEvent } from "@/server/lib/log";
import { redactKnownSecrets } from "@/server/lib/redact";
import type { ScrapeArgs } from "./custom-scrapers";
import type { ScrapeOutcome } from "./parsers";
import { scrapePensionInProcess } from "./scrape";

export type PensionIsolationMode = "off" | "on" | "required";

/** Same contract as bank scraper isolation; `PENNY_PENSION_ISOLATION` can override it. */
export function pensionIsolationMode(
  raw = process.env.PENNY_PENSION_ISOLATION ?? process.env.PENNY_SCRAPER_ISOLATION,
): PensionIsolationMode {
  return raw === "off" || raw === "required" ? raw : "on";
}

export interface PensionScrapeJob {
  fundId: PensionFund;
  credentials: PensionCredentials;
  connectionId: string;
}

export interface PensionScrapeBridge {
  session?: ScrapeArgs["session"];
  onProgress?: (message: string) => void;
  onOtpNeeded?: () => Promise<string>;
  timeoutMs?: number;
}

const EVENT = "__PENNY_PENSION_EVENT__";
const REQUEST = "__PENNY_PENSION_REQUEST__";
const RESULT = "__PENNY_PENSION_RESULT__";
const INPUT = "__PENNY_PENSION_INPUT__";
const ROOT = process.cwd();
const DEFAULT_MAX_OUTPUT = 32 * 1024 * 1024;
const STDERR_KEEP = 4096;

function workerPath(): string {
  return (
    process.env.PENNY_PENSION_WORKER ?? path.join(ROOT, "src", "server", "pension", "worker.mjs")
  );
}
function loaderPath(): string {
  return path.join(ROOT, "scripts", "scrapers", "ts-resolve.mjs");
}

function timeoutFor(override?: number): number {
  const raw = Number(override ?? process.env.PENNY_PENSION_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 100) return Math.min(raw, 1_200_000);
  return 10 * 60_000;
}

function maxOutput(): number {
  const raw = Number(process.env.PENNY_PENSION_MAX_OUTPUT ?? process.env.PENNY_SCRAPER_MAX_OUTPUT);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 256 * 1024 * 1024) : DEFAULT_MAX_OUTPUT;
}

// The child runs third-party scraper and browser code, so it sees only the environment it needs,
// never the app's secrets (AI keys, bot token, session salt). Credentials arrive on stdin.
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
  "PENNY_PENSION_ISOLATION",
  "PENNY_PENSION_DEBUG",
  "PENSION_SCRAPERS_HEADFUL",
  "PENSION_SCRAPERS_NO_SANDBOX",
  "PENNY_DISABLE_CHROMIUM_SANDBOX",
  "NODE_ENV",
  "TZ",
  "LANG",
  "LC_ALL",
  "DISPLAY",
  "XDG_RUNTIME_DIR",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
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
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}

interface ChildPayload {
  ok: boolean;
  result?: ScrapeOutcome;
  error?: string;
  retryable?: boolean;
  probe?: boolean;
}

interface ChildOutcome {
  payload: ChildPayload | null;
  stderr: string;
  code: number | null;
  timedOut: boolean;
  overflow: boolean;
}

function parseMarked<T>(stdout: string, mark: string): T | null {
  const at = stdout.lastIndexOf(mark);
  if (at < 0) return null;
  const line = stdout.slice(at + mark.length).split(/\r?\n/, 1)[0];
  if (!line) return null;
  try {
    return JSON.parse(line) as T;
  } catch {
    return null;
  }
}

function failure(errorMessage: string): ScrapeOutcome {
  return { success: false, accounts: [], errorMessage };
}

function jobJson(job: PensionScrapeJob): string {
  return JSON.stringify({
    fundId: job.fundId,
    credentials: job.credentials,
    connectionId: job.connectionId,
  });
}

/** One child run with a wall clock, an output cap, protocol bridge and a process-tree kill. */
function runChild(
  job: PensionScrapeJob,
  bridge: PensionScrapeBridge,
  timeoutMs: number,
): Promise<ChildOutcome> {
  return new Promise((resolve) => {
    const args = [
      "--max-old-space-size=768",
      "--experimental-transform-types",
      "--experimental-loader",
      pathToFileURL(loaderPath()).href,
      "--no-warnings",
      workerPath(),
    ];
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: childEnv() as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      detached: process.platform !== "win32",
    });

    let stdout = "";
    let pending = "";
    let stderr = "";
    let result: ChildPayload | null = null;
    let settled = false;
    const finish = (outcome: ChildOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      killTree(child);
      finish({ payload: result, stderr, code: null, timedOut: true, overflow: false });
    }, timeoutMs);

    const respond = (id: number, ok: boolean, value?: unknown, error?: string) => {
      if (settled || child.stdin.destroyed) return;
      const message = ok ? { id, ok: true, value } : { id, ok: false, error };
      child.stdin.write(`${INPUT}${JSON.stringify(message)}\n`);
    };

    const handleMessage = (raw: string) => {
      if (raw.startsWith(EVENT)) {
        const event = parseMarked<{ event?: string; message?: string }>(raw, EVENT);
        if (event?.event === "progress" && typeof event.message === "string")
          bridge.onProgress?.(event.message);
        return;
      }
      if (raw.startsWith(REQUEST)) {
        const request = parseMarked<{
          id?: number;
          action?: string;
          connectionId?: string;
          cookies?: unknown[];
        }>(raw, REQUEST);
        if (!request || typeof request.id !== "number" || !request.action) return;
        const id = request.id;
        if (request.action === "otp") {
          if (!bridge.onOtpNeeded) {
            respond(id, false, undefined, "SMS verification code is required.");
            return;
          }
          void Promise.resolve(bridge.onOtpNeeded()).then(
            (code) => respond(id, true, code),
            (error: unknown) =>
              respond(id, false, undefined, error instanceof Error ? error.message : String(error)),
          );
          return;
        }
        if (request.action === "session.load") {
          void Promise.resolve(bridge.session?.load(request.connectionId ?? "") ?? null).then(
            (cookies) => respond(id, true, cookies ?? null),
            () => respond(id, true, null),
          );
          return;
        }
        if (request.action === "session.save") {
          void Promise.resolve(
            bridge.session?.save(request.connectionId ?? "", request.cookies ?? []),
          ).then(
            () => respond(id, true, true),
            (error: unknown) =>
              respond(id, false, undefined, error instanceof Error ? error.message : String(error)),
          );
          return;
        }
        respond(id, false, undefined, "Unknown pension worker request.");
        return;
      }
      if (raw.includes(RESULT)) {
        const payload = parseMarked<ChildPayload>(raw, RESULT);
        if (!payload) return;
        result = payload;
        // A result is terminal even if the child keeps a browser handle open.
        finish({ payload, stderr, code: null, timedOut: false, overflow: false });
        killTree(child);
      }
    };

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (stdout.length > maxOutput()) {
        killTree(child);
        finish({ payload: null, stderr, code: null, timedOut: false, overflow: true });
        return;
      }
      pending += chunk;
      let at: number;
      while ((at = pending.indexOf("\n")) >= 0) {
        const line = pending.slice(0, at);
        pending = pending.slice(at + 1);
        handleMessage(line);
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
      if (pending.trim()) handleMessage(pending.trim());
      finish({
        payload: result,
        stderr,
        code,
        timedOut: false,
        overflow: false,
      });
    });

    child.stdin.write(`${jobJson(job)}\n`);
  });
}

let warned = false;
function warnFallback(reason: string): void {
  if (warned) return;
  warned = true;
  const message = `Pension scraper isolation unavailable, using the in-process scraper: ${reason}`;
  console.warn(`[pension] ${message}`);
  try {
    logEvent("pension.isolation.fallback", { reason });
  } catch {
    // Logging must never change the sync result.
  }
}

function inProcessArgs(job: PensionScrapeJob, bridge: PensionScrapeBridge): ScrapeArgs {
  return {
    fundId: job.fundId,
    credentials: job.credentials,
    connectionId: job.connectionId,
    session: bridge.session,
    onProgress: bridge.onProgress,
    onOtpNeeded: bridge.onOtpNeeded,
  };
}

/**
 * Runs a pension scraper in a separate Node process with a heap cap, a wall clock and an output
 * cap. Credentials travel on stdin; OTP codes and session cookies cross the parent bridge, never
 * the environment. `PENNY_PENSION_ISOLATION=required` fails closed; the default `on` falls back
 * in-process with a one-time warning so an unsupported runtime cannot stop every sync.
 */
export async function scrapePensionIsolated(
  job: PensionScrapeJob,
  bridge: PensionScrapeBridge = {},
): Promise<ScrapeOutcome> {
  const mode = pensionIsolationMode();
  if (mode === "off") return scrapePensionInProcess(job.fundId, inProcessArgs(job, bridge));
  /* v8 ignore next 6 -- Node-version guard; the Linux image and the device matrix cover the old runtime */
  if (!supportsTransformTypes()) {
    if (mode === "required")
      throw new Error("Pension isolation requires Node 22.7 or newer transform-types support.");
    warnFallback("Node runtime is older than 22.7");
    return scrapePensionInProcess(job.fundId, inProcessArgs(job, bridge));
  }
  if (
    !fs.existsSync(/*turbopackIgnore: true*/ workerPath()) ||
    !fs.existsSync(/*turbopackIgnore: true*/ loaderPath())
  ) {
    if (mode === "required") throw new Error("Pension isolation worker or loader is missing.");
    warnFallback("worker or loader file is missing");
    return scrapePensionInProcess(job.fundId, inProcessArgs(job, bridge));
  }

  const outcome = await runChild(job, bridge, timeoutFor(bridge.timeoutMs));
  if (outcome.timedOut) {
    return failure("The isolated pension scraper did not finish in time.");
  }
  if (outcome.overflow) {
    return failure("The isolated pension scraper returned more data than allowed.");
  }
  if (!outcome.payload) {
    const detail = outcome.stderr
      ? ` The isolated pension scraper stopped with: ${outcome.stderr.trim().slice(0, 500)}`
      : "";
    return failure(`The isolated pension scraper did not return a result.${detail}`);
  }
  if (outcome.payload.ok === false) {
    const message = outcome.payload.error ?? "The isolated pension scraper failed.";
    const secrets = Object.values(job.credentials).filter(
      (value): value is string => typeof value === "string" && value.length >= 4,
    );
    return failure(redactKnownSecrets(message, secrets));
  }
  if (!outcome.payload.result) {
    return failure("The isolated pension scraper returned an empty result.");
  }
  return outcome.payload.result;
}

/** Smoke check: can the worker import the scraper graph? */
export async function probePensionWorker(): Promise<boolean> {
  if (
    !supportsTransformTypes() ||
    !fs.existsSync(/*turbopackIgnore: true*/ workerPath()) ||
    !fs.existsSync(/*turbopackIgnore: true*/ loaderPath())
  )
    return false;
  const outcome = await new Promise<ChildOutcome>((resolve) => {
    const args = [
      "--max-old-space-size=768",
      "--experimental-transform-types",
      "--experimental-loader",
      pathToFileURL(loaderPath()).href,
      "--no-warnings",
      workerPath(),
      "--probe",
    ];
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: childEnv() as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let settled = false;
    const finish = (outcome: ChildOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      killTree(child);
      finish({ payload: null, stderr: "", code: null, timedOut: true, overflow: false });
    }, 30_000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("close", (code) => {
      finish({
        payload: parseMarked<ChildPayload>(stdout, RESULT),
        stderr: "",
        code,
        timedOut: false,
        overflow: false,
      });
    });
    child.on("error", () =>
      finish({ payload: null, stderr: "", code: null, timedOut: false, overflow: false }),
    );
  });
  return outcome.payload?.ok === true && outcome.payload.probe === true;
}
