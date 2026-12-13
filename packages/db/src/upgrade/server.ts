import http from "node:http";
import crypto from "node:crypto";
import type { UpgradeState } from "./state";

export interface UpgradeServiceRunner {
  state: UpgradeState;
  start(): Promise<UpgradeState>;
  resume(): Promise<UpgradeState>;
  rollback(): Promise<UpgradeState>;
}

export interface UpgradeServiceOptions {
  runner: UpgradeServiceRunner;
  token: string;
  host?: string;
  port?: number;
}

export interface UpgradeService {
  url: string;
  port: number;
  close(): Promise<void>;
}

function cookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return result;
}

function json(res: http.ServerResponse, status: number, value: unknown): void {
  const body = `${JSON.stringify(value)}\n`;
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

function securityHeaders(): Record<string, string> {
  return {
    "cache-control": "no-store",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "content-security-policy":
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'self'",
  };
}

function pageHtml(): string {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Penny upgrade</title>
<style>
:root{color-scheme:light dark;--bg:#f7f7f4;--ink:#1e2321;--muted:#5b6460;--line:#dfe3df;--brand:#1f7a5c;--ring:#d8e6df;--danger:#a33b2f}
@media (prefers-color-scheme:dark){:root{--bg:#121715;--ink:#edf2ef;--muted:#a6b0ab;--line:#2b3632;--brand:#54c39b;--ring:#24352f;--danger:#f08a7e}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
main{max-width:760px;margin:0 auto;padding:clamp(24px,5vw,56px)}
h1{font-size:clamp(26px,4vw,38px);margin:0 0 8px;letter-spacing:-.03em}
.sub{color:var(--muted);margin:0 0 28px}
.ring{display:flex;gap:18px;align-items:center;margin:20px 0}
.ring .bar{flex:1;height:14px;border-radius:999px;background:var(--ring);overflow:hidden}
.ring .fill{height:100%;width:0;background:var(--brand);border-radius:999px;transition:width .3s ease}
.pct{font-variant-numeric:tabular-nums;font-weight:700;font-size:22px;min-width:64px;text-align:end}
.counts{display:flex;gap:16px;flex-wrap:wrap;color:var(--muted);font-variant-numeric:tabular-nums}
.phases{list-style:none;padding:0;margin:26px 0;display:grid;gap:6px}
.phases li{display:flex;gap:10px;align-items:center;color:var(--muted)}
.phases li.done{color:var(--ink)}.phases li.current{color:var(--brand);font-weight:650}
.dot{width:10px;height:10px;border-radius:50%;background:var(--line);flex:none}
li.done .dot{background:var(--brand)}li.current .dot{background:var(--brand);box-shadow:0 0 0 4px var(--ring)}
.error{border:1px solid var(--danger);border-radius:12px;padding:14px 16px;margin:18px 0;color:var(--danger)}
.error[hidden]{display:none}
.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}
button{font:inherit;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:10px;padding:10px 16px;cursor:pointer}
button.primary{background:var(--brand);border-color:var(--brand);color:#fff}
button:focus-visible{outline:3px solid var(--brand);outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
</style>
</head>
<body>
<main>
  <h1 data-i18n="title">Penny עוברת ל-PostgreSQL</h1>
  <p class="sub" data-i18n="subtitle">השדרוג מציג התקדמות אמיתית ונשאר זמין גם כשהאפליקציה למטה.</p>
  <section aria-live="polite">
    <p id="phase">—</p>
    <div class="ring">
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="fill" id="fill"></div>
      </div>
      <div class="pct" id="pct">0%</div>
    </div>
    <div class="counts"><span id="counts">0 / 0</span><span id="rate"></span><span id="eta"></span></div>
  </section>
  <ol class="phases" id="phases"></ol>
  <div class="error" id="error" hidden></div>
  <div class="actions" id="actions"></div>
  <p class="sub" data-i18n="safe">אפשר לעצור בבטחה; הגיבוי נשאר זמין. אין כאן נתוני בית.</p>
</main>
<script>
const copy = {
  he: {title:"Penny עוברת ל-PostgreSQL", subtitle:"השדרוג מציג התקדמות אמיתית ונשאר זמין גם כשהאפליקציה למטה.", safe:"אפשר לעצור בבטחה; הגיבוי נשאר זמין. אין כאן נתוני בית.", start:"התחל שדרוג", resume:"המשך", rollback:"חזור לגרסה הקודמת", retry:"נסה שוב", done:"מוכן", failed:"נכשל", running:"פועל", idle:"ממתין", phases:{preflight:"בדיקות מקדימות",backup:"גיבוי",prepare:"הכנה",copy:"העתקה",verify:"אימות",cutover:"מעבר",wake:"הפעלה",done:"סיום",rollback:"חזרה",rolled_back:"חזרנו"}},
  en: {title:"Penny is moving to PostgreSQL", subtitle:"The upgrade shows real progress and stays available while the app is down.", safe:"You can stop safely; the backup stays available. No household values are shown.", start:"Start upgrade", resume:"Resume", rollback:"Roll back", retry:"Retry", done:"Done", failed:"Failed", running:"Running", idle:"Waiting", phases:{preflight:"Preflight",backup:"Backup",prepare:"Prepare",copy:"Copy",verify:"Verify",cutover:"Cut over",wake:"Wake",done:"Done",rollback:"Rollback",rolled_back:"Rolled back"}},
  ru: {title:"Penny переходит на PostgreSQL", subtitle:"Обновление показывает реальный прогресс и остаётся доступным, пока приложение выключено.", safe:"Можно безопасно остановиться; резервная копия сохраняется. Данные домохозяйства не отображаются.", start:"Начать обновление", resume:"Продолжить", rollback:"Вернуться назад", retry:"Повторить", done:"Готово", failed:"Ошибка", running:"Работает", idle:"Ожидание", phases:{preflight:"Проверка",backup:"Резервная копия",prepare:"Подготовка",copy:"Копирование",verify:"Проверка",cutover:"Переключение",wake:"Запуск",done:"Готово",rollback:"Откат",rolled_back:"Откат выполнен"}}
};
const preferred = (navigator.language || "en").slice(0,2);
const t = copy[preferred] || copy.en;
document.documentElement.lang = copy[preferred] ? preferred : "en";
document.documentElement.dir = preferred === "he" ? "rtl" : "ltr";
document.querySelectorAll("[data-i18n]").forEach((node) => { const key = node.getAttribute("data-i18n"); if (t[key]) node.textContent = t[key]; });
const phases = ["preflight","backup","prepare","copy","verify","cutover","wake","done"];
const phaseList = document.getElementById("phases");
phaseList.innerHTML = phases.map((phase) => '<li data-phase="' + phase + '"><span class="dot" aria-hidden="true"></span><span>' + (t.phases[phase] || phase) + '</span></li>').join("");
let state = null;
function render(next) {
  state = next;
  const p = state.progress || {};
  const percent = Number(p.percent || 0);
  document.getElementById("phase").textContent = (state.error && state.error.message) || (t.phases[state.phase] || state.phase) + " · " + (t[state.status] || state.status);
  document.getElementById("fill").style.width = percent + "%";
  document.querySelector(".bar").setAttribute("aria-valuenow", String(percent));
  document.getElementById("pct").textContent = percent + "%";
  document.getElementById("counts").textContent = (p.rowsCopied || 0).toLocaleString() + " / " + (p.rowsTotal || 0).toLocaleString();
  document.getElementById("rate").textContent = p.rowsPerSecond ? Math.round(p.rowsPerSecond).toLocaleString() + " rows/s" : "";
  document.getElementById("eta").textContent = p.etaSeconds !== null && p.etaSeconds !== undefined ? "~" + p.etaSeconds + "s" : "";
  const current = phases.indexOf(state.phase);
  phaseList.querySelectorAll("li").forEach((li, index) => { li.className = index < current || state.status === "completed" ? "done" : index === current ? "current" : ""; });
  const error = document.getElementById("error");
  if (state.error) { error.hidden = false; error.textContent = state.error.message + " [" + state.error.code + "]"; } else { error.hidden = true; }
  const actions = document.getElementById("actions");
  actions.innerHTML = "";
  const add = (label, action, primary) => { const b = document.createElement("button"); b.textContent = label; if (primary) b.className = "primary"; b.onclick = () => post(action); actions.appendChild(b); };
  if (state.status === "idle" || state.status === "rolled_back") add(t.start, "start", true);
  if (state.resumeAvailable) add(t.resume, "resume", true);
  if (state.error && state.error.retryable) add(t.retry, "start");
  if (state.rollbackAvailable && (state.status === "failed" || state.phase === "done")) add(t.rollback, "rollback");
}
async function post(action) {
  await fetch("/upgrade/" + action, { method: "POST", headers: { "x-penny-upgrade": "1" } });
  await refresh();
}
async function refresh() {
  const response = await fetch("/upgrade/state", { headers: { accept: "application/json" } });
  if (response.ok) render(await response.json());
}
refresh().then(() => {
  if (window.EventSource) {
    const source = new EventSource("/upgrade/events");
    source.onmessage = (event) => { try { render(JSON.parse(event.data)); } catch {} };
  } else {
    setInterval(refresh, 1500);
  }
});
</script>
</body>
</html>`;
}

export async function startUpgradeService(options: UpgradeServiceOptions): Promise<UpgradeService> {
  const host = options.host ?? "127.0.0.1";
  if (host !== "127.0.0.1" && host !== "::1") {
    throw new Error("the upgrade service must bind to loopback");
  }
  if (!options.token || options.token.length < 24) {
    throw new Error("the upgrade service needs a one-time token of at least 24 characters");
  }
  const server = http.createServer((req, res) => {
    void handle(req, res, options, host);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    url: `http://${host}:${port}/`,
    port,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function handle(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: UpgradeServiceOptions,
  host: string,
): Promise<void> {
  const url = new URL(req.url ?? "/", `http://${host}`);
  const cookie = cookies(req.headers.cookie);
  const authorized = cookie.penny_upgrade === options.token;

  if (url.pathname === "/health") {
    return json(res, 200, {
      ok: true,
      phase: options.runner.state.phase,
      status: options.runner.state.status,
    });
  }

  if (url.pathname === "/" && req.method === "GET") {
    if (!authorized) {
      const token = url.searchParams.get("token");
      if (token && token === options.token) {
        res.writeHead(302, {
          "set-cookie": `penny_upgrade=${encodeURIComponent(options.token)}; HttpOnly; SameSite=Strict; Path=/`,
          location: "/",
          ...securityHeaders(),
        });
        res.end();
        return;
      }
      return json(res, 401, { error: "unauthorized" });
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...securityHeaders() });
    res.end(pageHtml());
    return;
  }

  if (!authorized) return json(res, 401, { error: "unauthorized" });

  if (url.pathname === "/upgrade/state" && req.method === "GET") {
    return json(res, 200, options.runner.state);
  }

  if (url.pathname === "/upgrade/events" && req.method === "GET") {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
    });
    let last = "";
    const send = () => {
      const value = JSON.stringify(options.runner.state);
      if (value !== last) {
        last = value;
        res.write(`data: ${value}\n\n`);
      }
    };
    send();
    const timer = setInterval(send, 500);
    req.on("close", () => clearInterval(timer));
    return;
  }

  if (req.method === "POST") {
    if (req.headers["x-penny-upgrade"] !== "1")
      return json(res, 400, { error: "missing request header" });
    const action = url.pathname.split("/").pop();
    try {
      if (action === "start") await options.runner.start();
      else if (action === "resume") await options.runner.resume();
      else if (action === "rollback") await options.runner.rollback();
      else return json(res, 404, { error: "not found" });
      return json(res, 202, options.runner.state);
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }

  return json(res, 404, { error: "not found" });
}

export function createToken(): string {
  return crypto.randomBytes(24).toString("hex");
}
