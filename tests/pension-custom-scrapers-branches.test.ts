import fs from "node:fs";
import nodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// L1: the hand-written pension scrapers. Chromium is replaced by a scripted Page/ElementHandle
// pair, but everything above the browser boundary is real: the signed-in checks, the OTP flow,
// the in-page extraction callbacks, the parsers and the statement-file reader.
const launch = vi.hoisted(() => vi.fn());
const usePlugin = vi.hoisted(() => vi.fn());

vi.mock("puppeteer", () => ({ default: {} }));
vi.mock("puppeteer-extra", () => ({ addExtra: () => ({ use: usePlugin, launch }) }));
vi.mock("puppeteer-extra-plugin-stealth", () => ({ default: () => ({ name: "stealth" }) }));
vi.mock("israeli-pension-scrapers", () => ({ scrapePension: vi.fn() }));

import { scrapeCustom, type CustomFund, type ScrapeArgs } from "@/server/pension/custom-scrapers";
import { SYNC_ERRORS } from "@/lib/sync-errors";

type Rect = { width: number; height: number; left: number; top: number };
type Style = { display: string; visibility: string };

interface ElementOptions {
  text?: string;
  id?: string;
  className?: string;
  attrs?: Record<string, string>;
  disabled?: boolean;
  value?: string;
  rect?: Partial<Rect>;
  style?: Partial<Style>;
  innerText?: string;
  failDispatch?: boolean;
}

function parseSelector(selector: string): string[] {
  return selector
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function matchesSimple(element: FakeElement, raw: string): boolean {
  const selector = raw.trim();
  if (!selector || selector === "*") return true;
  const token =
    /(\*)|([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([*^$~]?)=(["']?)([^\]"']*)\7)?\]/g;
  let consumed = 0;
  let match: RegExpExecArray | null;
  while ((match = token.exec(selector))) {
    consumed += match[0].length;
    if (match[1]) continue;
    if (match[2]) {
      if (element.tagName.toLowerCase() !== match[2].toLowerCase()) return false;
    } else if (match[3]) {
      if ((element.attrs.get("id") ?? "") !== match[3]) return false;
    } else if (match[4]) {
      if (!element.classes().includes(match[4])) return false;
    } else if (match[5]) {
      const actual = element.attrs.get(match[5]);
      if (actual == null) return false;
      const op = match[6] ?? "";
      const wanted = match[8] ?? "";
      if (!op) continue;
      if (op === "=" && actual !== wanted) return false;
      if (op === "*" && !actual.includes(wanted)) return false;
      if (op === "^" && !actual.startsWith(wanted)) return false;
      if (op === "$" && !actual.endsWith(wanted)) return false;
      if (op === "~" && !actual.split(/\s+/).includes(wanted)) return false;
    }
  }
  return consumed === selector.length;
}

function matchesList(element: FakeElement, selector: string): boolean {
  return parseSelector(selector).some((part) => matchesSimple(element, part));
}

function closestFrom(start: FakeElement, selector: string): FakeElement | null {
  let current: FakeElement | null = start;
  while (current) {
    if (matchesList(current, selector)) return current;
    current = current.parentElement;
  }
  return null;
}

class FakeElement {
  readonly tagName: string;
  parentElement: FakeElement | null = null;
  readonly children: FakeElement[] = [];
  readonly attrs = new Map<string, string>();
  readonly rect: Rect;
  readonly style: Style;
  disabled = false;
  value = "";
  failDispatch = false;
  clicked = 0;
  private ownText = "";
  private textOverride: string | null = null;
  private classText = "";

  constructor(tagName: string, options: ElementOptions = {}) {
    this.tagName = tagName.toUpperCase();
    this.ownText = options.text ?? "";
    this.textOverride = options.innerText ?? null;
    this.classText = options.className ?? "";
    this.disabled = options.disabled ?? false;
    this.value = options.value ?? "";
    this.failDispatch = options.failDispatch ?? false;
    if (options.id) this.attrs.set("id", options.id);
    for (const [name, value] of Object.entries(options.attrs ?? {})) this.attrs.set(name, value);
    this.rect = { width: 120, height: 24, left: 10, top: 10, ...options.rect };
    this.style = { display: "block", visibility: "visible", ...options.style };
  }

  append(...children: FakeElement[]): this {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
    return this;
  }

  classes(): string[] {
    return this.classText.split(/\s+/).filter(Boolean);
  }

  get className(): string {
    return this.classText;
  }

  set className(value: string) {
    this.classText = value;
  }

  get id(): string {
    return this.attrs.get("id") ?? "";
  }

  get textContent(): string {
    return this.ownText + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    this.ownText = value;
    this.children.length = 0;
  }

  get innerText(): string {
    return this.textOverride ?? this.textContent;
  }

  set innerText(value: string) {
    this.textOverride = value;
  }

  get previousElementSibling(): FakeElement | null {
    if (!this.parentElement) return null;
    const index = this.parentElement.children.indexOf(this);
    return index > 0 ? this.parentElement.children[index - 1] : null;
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  contains(other: FakeElement | null): boolean {
    if (!other) return false;
    if (other === this) return true;
    return this.children.some((child) => child.contains(other));
  }

  getBoundingClientRect(): Rect {
    return this.rect;
  }

  dispatchEvent(): boolean {
    return true;
  }

  closest(selector: string): FakeElement | null {
    return closestFrom(this, selector);
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    const visit = (element: FakeElement) => {
      for (const child of element.children) {
        if (matchesList(child, selector)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }
}

class FakeDocument {
  readonly root = new FakeElement("html");
  readonly body = new FakeElement("body");
  elementAtPoint: FakeElement | null = null;

  constructor() {
    this.root.append(this.body);
  }

  elementFromPoint(): FakeElement | null {
    return this.elementAtPoint;
  }

  querySelector(selector: string): FakeElement | null {
    return this.root.querySelector(selector);
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.root.querySelectorAll(selector);
  }
}

interface DomEnv {
  document: FakeDocument;
  window: {
    location: { pathname: string; hostname: string; href: string };
    getComputedStyle: (element: FakeElement) => Style;
  };
  clicks: FakeElement[];
  typed: { element: FakeElement; value: string }[];
  onElementClick?: (element: FakeElement) => void;
}

class FakeEvent {
  readonly type: string;
  readonly bubbles: boolean;
  constructor(type: string, init?: { bubbles?: boolean }) {
    this.type = type;
    this.bubbles = init?.bubbles ?? false;
  }
}

function withDom<T>(env: DomEnv, run: () => T): T {
  const globals = globalThis as unknown as {
    window?: unknown;
    document?: unknown;
    Event?: unknown;
  };
  const saved = { window: globals.window, document: globals.document, Event: globals.Event };
  globals.window = env.window;
  globals.document = env.document;
  globals.Event = FakeEvent;
  try {
    return run();
  } finally {
    globals.window = saved.window;
    globals.document = saved.document;
    globals.Event = saved.Event;
  }
}

interface PageOptions {
  url?: string;
  cookies?: unknown[];
  setCookieError?: boolean;
  closeError?: boolean;
  newPageError?: boolean;
  networkIdleError?: boolean;
  gotoError?: Error | ((url: string) => Error | undefined);
  onGoto?: (url: string, page: FakePage) => void;
  queryError?: { selector: string; remaining: number; error: Error };
  onCdpSend?: (method: string, params: Record<string, unknown>) => void;
  frames?: FakeFrame[];
  frameEvaluateError?: Error;
}

class FakeHandle {
  constructor(
    readonly element: FakeElement,
    private readonly env: DomEnv,
    private readonly options: PageOptions,
  ) {}

  async evaluate(fn: (element: FakeElement, ...args: unknown[]) => unknown, ...args: unknown[]) {
    if (this.element.failDispatch && String(fn).includes("dispatchEvent"))
      throw new Error("dispatch failed");
    const pageArgs = args.map((arg) => (arg instanceof FakeHandle ? arg.element : arg));
    return withDom(this.env, () => fn(this.element, ...pageArgs));
  }

  async click(): Promise<void> {
    this.element.clicked += 1;
    this.env.clicks.push(this.element);
    this.env.onElementClick?.(this.element);
  }

  async type(value: string): Promise<void> {
    this.element.value += value;
    this.env.typed.push({ element: this.element, value });
  }

  async $(selector: string): Promise<FakeHandle | null> {
    const element = this.element.querySelector(selector);
    return element ? new FakeHandle(element, this.env, this.options) : null;
  }

  async $$(selector: string): Promise<FakeHandle[]> {
    return this.element
      .querySelectorAll(selector)
      .map((element) => new FakeHandle(element, this.env, this.options));
  }
}

class FakeFrame {
  constructor(
    readonly urlValue: string,
    readonly env: DomEnv,
    private readonly options: PageOptions,
  ) {}

  url(): string {
    return this.urlValue;
  }

  async evaluate(fn: (...args: unknown[]) => unknown, ...args: unknown[]): Promise<unknown> {
    if (this.options.frameEvaluateError) throw this.options.frameEvaluateError;
    return withDom(this.env, () => fn(...args));
  }
}

class FakePage {
  readonly userAgents: string[] = [];
  readonly headers: Record<string, string>[] = [];
  readonly navigations: string[] = [];
  readonly keys: string[] = [];
  urlValue: string;
  private readonly main: FakeFrame;

  constructor(
    readonly env: DomEnv,
    readonly options: PageOptions,
    private readonly browserRef: FakeBrowser,
  ) {
    this.urlValue = options.url ?? "about:blank";
    this.main = new FakeFrame(this.urlValue, env, options);
  }

  async goto(url: string): Promise<void> {
    this.navigations.push(url);
    if (this.options.gotoError) {
      const error =
        typeof this.options.gotoError === "function"
          ? this.options.gotoError(url)
          : this.options.gotoError;
      if (error) throw error;
    }
    this.urlValue = url;
    (this.main as unknown as { urlValue: string }).urlValue = url;
    this.options.onGoto?.(url, this);
  }

  async setUserAgent(value: string): Promise<void> {
    this.userAgents.push(value);
  }

  async setExtraHTTPHeaders(headers: Record<string, string>): Promise<void> {
    this.headers.push(headers);
  }

  async $$(selector: string): Promise<FakeHandle[]> {
    const failure = this.options.queryError;
    if (failure && failure.remaining > 0 && selector === failure.selector) {
      failure.remaining -= 1;
      throw failure.error;
    }
    return this.env.document
      .querySelectorAll(selector)
      .map((element) => new FakeHandle(element, this.env, this.options));
  }

  async $(selector: string): Promise<FakeHandle | null> {
    return (await this.$$(selector))[0] ?? null;
  }

  async waitForSelector(): Promise<void> {}

  async evaluate(fn: (...args: unknown[]) => unknown, ...args: unknown[]): Promise<unknown> {
    return withDom(this.env, () => fn(...args));
  }

  async waitForFunction(fn: () => boolean): Promise<boolean> {
    const ok = withDom(this.env, () => Boolean(fn()));
    if (!ok) throw new Error("waitForFunction timed out");
    return true;
  }

  async waitForNetworkIdle(): Promise<void> {
    if (this.options.networkIdleError) throw new Error("network idle timed out");
  }

  async setCookie(): Promise<void> {}

  async cookies(): Promise<unknown[]> {
    return this.options.cookies ?? [];
  }

  async close(): Promise<void> {}

  on(): void {}

  url(): string {
    return this.urlValue;
  }

  frames(): FakeFrame[] {
    return this.options.frames ?? [this.main];
  }

  mainFrame(): FakeFrame {
    return this.main;
  }

  keyboard = {
    press: async (key: string): Promise<void> => {
      this.keys.push(key);
    },
  };

  browser(): FakeBrowser {
    return this.browserRef;
  }
}

class FakeBrowser {
  readonly pages: FakePage[] = [];
  readonly setCookies: unknown[][] = [];
  closeCalls = 0;
  private readonly cdp: {
    send: (method: string, params: Record<string, unknown>) => Promise<void>;
  } = { send: async () => {} };

  constructor(private readonly options: PageOptions) {
    this.cdp = {
      send: async (method: string, params: Record<string, unknown>) => {
        this.options.onCdpSend?.(method, params);
      },
    };
  }

  async newPage(): Promise<FakePage> {
    if (this.options.newPageError) throw new Error("new page failed");
    const page = this.pages.shift();
    if (!page) throw new Error("no page configured");
    return page;
  }

  async setCookie(...cookies: unknown[]): Promise<void> {
    this.setCookies.push(cookies);
    if (this.options.setCookieError) throw new Error("cookie jar closed");
  }

  async cookies(): Promise<unknown[]> {
    return this.options.cookies ?? [];
  }

  async close(): Promise<void> {
    this.closeCalls += 1;
    if (this.options.closeError) throw new Error("close failed");
  }

  target(): {
    createCDPSession: () => Promise<{
      send: (method: string, params: Record<string, unknown>) => Promise<void>;
    }>;
  } {
    return {
      createCDPSession: async () => ({
        send: async (method: string, params: Record<string, unknown>) => {
          await this.cdp.send(method, params);
        },
      }),
    };
  }
}

function element(
  tagName: string,
  options: ElementOptions = {},
  ...children: FakeElement[]
): FakeElement {
  return new FakeElement(tagName, options).append(...children);
}

function makeEnv(build?: (env: DomEnv) => void): DomEnv {
  const env: DomEnv = {
    document: new FakeDocument(),
    window: {
      location: { pathname: "/", hostname: "example.com", href: "https://example.com/" },
      getComputedStyle: (target) => target.style,
    },
    clicks: [],
    typed: [],
  };
  build?.(env);
  return env;
}

function makeScene(env: DomEnv, options: PageOptions = {}) {
  const browser = new FakeBrowser(options);
  const page = new FakePage(env, options, browser);
  browser.pages.push(page);
  launch.mockResolvedValue(browser);
  return { browser, page };
}

function makeArgs(overrides: Partial<ScrapeArgs> = {}): ScrapeArgs {
  return {
    fundId: "harel",
    credentials: {
      id: "123456789",
      phone: "0501234567",
      username: "excellence-user",
      password: "excellence-pass",
    },
    headless: true,
    ...overrides,
  };
}

async function runFund(
  fund: CustomFund,
  env: DomEnv,
  options: PageOptions = {},
  args: Partial<ScrapeArgs> = {},
) {
  const scene = makeScene(env, options);
  const scrapeArgs = makeArgs({ fundId: fund, ...args });
  const pending = scrapeCustom(fund, scrapeArgs);
  await vi.runAllTimersAsync();
  const outcome = await pending;
  return { outcome, args: scrapeArgs, ...scene };
}

function input(attrs: Record<string, string>, options: ElementOptions = {}): FakeElement {
  return element("input", { attrs, ...options });
}

function button(text: string, options: ElementOptions = {}): FakeElement {
  return element("button", { text, ...options });
}

describe("custom pension scrapers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    launch.mockReset();
    delete process.env.PENSION_SCRAPERS_HEADFUL;
    delete process.env.PENNY_DISABLE_CHROMIUM_SANDBOX;
    delete process.env.PENSION_SCRAPERS_NO_SANDBOX;
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    delete process.env.PENSION_SCRAPERS_HEADFUL;
    delete process.env.PENNY_DISABLE_CHROMIUM_SANDBOX;
    delete process.env.PENSION_SCRAPERS_NO_SANDBOX;
  });

  describe("Altshuler", () => {
    function altshulerEnv(cardOptions: { amount?: string; track?: string; account?: string } = {}) {
      return makeEnv((env) => {
        env.window.location = {
          pathname: "/dashboard",
          hostname: "online.as-invest.co.il",
          href: "https://online.as-invest.co.il/dashboard",
        };
        env.document.body.append(
          input({ placeholder: "ת.ז" }),
          input({ placeholder: "טלפון" }),
          button("שלחו לי סיסמה"),
          input({ placeholder: "קוד" }),
          button("אישור"),
          element(
            "div",
            { className: "cases-box" },
            element("div", {
              className: "account-number",
              text: cardOptions.account ?? "12-345-678",
            }),
            element("div", {
              className: "tracks",
              text: `שם המסלול: ${cardOptions.track ?? "מסלול כללי"}`,
            }),
            element("div", { className: "amount", text: cardOptions.amount ?? "₪ 1,234.50" }),
          ),
        );
      });
    }

    it("signs in, answers the OTP and parses the product cards", async () => {
      const otp = vi.fn(async () => "123456");
      const progress: string[] = [];
      const save = vi.fn(async () => {});
      const load = vi.fn(async () => [{ name: "sid", value: "abc" }]);
      const { outcome, page, browser } = await runFund(
        "altshuler",
        altshulerEnv(),
        {},
        {
          onOtpNeeded: otp,
          onProgress: (step) => progress.push(step),
          session: { load, save },
          connectionId: "altshuler-1",
        },
      );

      expect(outcome.success).toBe(true);
      expect(outcome.accounts).toHaveLength(1);
      expect(outcome.accounts[0]).toMatchObject({
        accountNumber: "12345678",
        balance: 1234.5,
        currency: "ILS",
      });
      expect(progress).toEqual(["login", "otp", "balances"]);
      expect(otp).toHaveBeenCalledTimes(1);
      expect(load).toHaveBeenCalledWith("altshuler-1");
      expect(browser.setCookies).toHaveLength(1);
      expect(save).toHaveBeenCalledWith("altshuler-1", expect.any(Array));
      expect(page.userAgents[0]).toContain("Mozilla/5.0");
      expect(page.headers[0]).toEqual({ "Accept-Language": "he-IL,he;q=0.9,en;q=0.8" });
    });

    it("fails the login when a required field is missing", async () => {
      const env = altshulerEnv();
      (env.document.body as unknown as { children: typeof env.document.body.children }).children =
        env.document.body.children.filter((child) => child.getAttribute("placeholder") !== "טלפון");
      const { outcome, args } = await runFund(
        "altshuler",
        env,
        {},
        {
          credentials: { id: "123456789", phone: undefined },
          session: undefined,
        },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionLoginFailed);
      expect(args.session).toBeUndefined();
    });

    it("fails after the OTP window closes without a code", async () => {
      const env = altshulerEnv();
      (env.document.body as unknown as { children: typeof env.document.body.children }).children =
        env.document.body.children.filter((child) => child.getAttribute("placeholder") !== "קוד");
      const { outcome } = await runFund(
        "altshuler",
        env,
        {},
        {
          onOtpNeeded: async () => "123456",
        },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionLoginFailed);
    });

    it("turns a missing OTP callback into an unexpected-failure result", async () => {
      const { outcome } = await runFund(
        "altshuler",
        altshulerEnv(),
        {},
        {
          onOtpNeeded: undefined,
        },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain(SYNC_ERRORS.pensionUnexpected);
      expect(outcome.errorMessage).toContain("SMS verification code is required.");
    });

    it("reports an incomplete table when a card has no readable amount", async () => {
      const { outcome } = await runFund(
        "altshuler",
        altshulerEnv({ amount: "not-a-number", track: "", account: "" }),
        {},
        { onOtpNeeded: async () => "123456" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionIncomplete);
    });

    it("retries a context destroyed while looking for the login form", async () => {
      const env = altshulerEnv();
      const { outcome } = await runFund(
        "altshuler",
        env,
        {
          queryError: {
            selector: 'input[placeholder*="ת.ז"]',
            remaining: 1,
            error: new Error("Execution context was destroyed"),
          },
        },
        { onOtpNeeded: async () => "123456" },
      );

      expect(outcome.success).toBe(true);
    });

    it("fails when the page query throws a non-navigation error", async () => {
      const { outcome } = await runFund(
        "altshuler",
        altshulerEnv(),
        {
          queryError: {
            selector: 'input[placeholder*="ת.ז"]',
            remaining: 1,
            error: new Error("network socket broke"),
          },
        },
        { onOtpNeeded: async () => "123456" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain(SYNC_ERRORS.pensionUnexpected);
      expect(outcome.errorMessage).toContain("network socket broke");
    });

    it("survives a failing input-event dispatch", async () => {
      const env = altshulerEnv();
      for (const child of env.document.body.children) {
        if (child.tagName === "INPUT") child.failDispatch = true;
      }
      const { outcome } = await runFund(
        "altshuler",
        env,
        {},
        {
          onOtpNeeded: async () => "123456",
        },
      );

      expect(outcome.success).toBe(true);
      expect(env.typed.map((entry) => entry.value)).toContain("123456789");
    });

    it("retries a context destroyed while clicking the submit button", async () => {
      const { outcome } = await runFund(
        "altshuler",
        altshulerEnv(),
        {
          queryError: {
            selector: 'button, [role="button"], input[type="submit"]',
            remaining: 1,
            error: new Error("Cannot find context with specified id"),
          },
        },
        { onOtpNeeded: async () => "123456" },
      );

      expect(outcome.success).toBe(true);
    });

    it("gives up after three context-destroyed click attempts", async () => {
      const { outcome } = await runFund(
        "altshuler",
        altshulerEnv(),
        {
          queryError: {
            selector: 'button, [role="button"], input[type="submit"]',
            remaining: 3,
            error: new Error("Target closed"),
          },
        },
        { onOtpNeeded: async () => "123456" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain("Target closed");
    });

    it("falls back to a submit button when no label matches", async () => {
      const env = altshulerEnv();
      (env.document.body as unknown as { children: typeof env.document.body.children }).children =
        env.document.body.children.filter((child) => child.tagName !== "BUTTON");
      env.document.body.append(
        input({ type: "submit", value: "go" }, { value: "go", rect: { width: 0 } }),
        button("אישור"),
      );
      // The labelled submit is gone, so the generic submit button is the only way forward.
      const submit = element("button", { attrs: { type: "submit" }, text: "continue" });
      env.document.body.append(submit);
      const { outcome } = await runFund(
        "altshuler",
        env,
        {},
        {
          onOtpNeeded: async () => "123456",
        },
      );

      expect(outcome.success).toBe(true);
      expect(submit.clicked).toBeGreaterThan(0);
    });

    it("prefers the OTP confirm button inside the code input's dialog", async () => {
      const env = altshulerEnv();
      (env.document.body as unknown as { children: typeof env.document.body.children }).children =
        env.document.body.children.filter(
          (child) => child.getAttribute("placeholder") !== "קוד" && child.textContent !== "אישור",
        );
      const dialog = element("div", { className: "modal" });
      const code = input({ placeholder: "קוד" });
      const inside = button("אישור");
      const outside = button("אישור");
      dialog.append(code, inside);
      env.document.body.append(outside, dialog);
      const { outcome } = await runFund(
        "altshuler",
        env,
        {},
        {
          onOtpNeeded: async () => "123456",
        },
      );

      expect(outcome.success).toBe(true);
      expect(inside.clicked).toBeGreaterThan(0);
      expect(outside.clicked).toBe(0);
    });
  });

  describe("Phoenix", () => {
    function phoenixEnv(
      options: {
        cards?: boolean;
        incomplete?: boolean;
        savingsText?: boolean;
        savingsLink?: boolean;
        appMarker?: boolean;
      } = {},
    ) {
      return makeEnv((env) => {
        env.window.location = {
          pathname: "/",
          hostname: "my.fnx.co.il",
          href: "https://my.fnx.co.il/",
        };
        env.document.body.innerText = [
          options.savingsText === false ? "" : "פירוט מוצרים",
          options.appMarker === false ? "" : 'סה"כ השקעות וחסכונות',
        ].join("\n");
        env.document.body.append(
          input({ placeholder: "ת.ז" }),
          input({ placeholder: "טלפון" }),
          button("שלחו לי קוד כניסה"),
          input({ placeholder: "קוד" }),
          button("אישור"),
        );
        if (options.appMarker !== false) env.document.body.append(element("app-saving-item"));
        if (options.savingsLink !== false)
          env.document.body.append(element("a", { attrs: { href: "/savings" } }));
        if (options.cards !== false) {
          env.document.body.append(
            element("div", { text: "קרן פנסיה" }),
            element(
              "div",
              {},
              element("div", { text: "מספר חשבון 12345" }),
              element("div", {
                text: options.incomplete ? "סכום חיסכון לא זמין" : "סכום חיסכון ₪ 1,000",
              }),
            ),
          );
        }
      });
    }

    it("clicks the savings tab and parses the product cards even when network idle fails", async () => {
      const env = phoenixEnv();
      const progress: string[] = [];
      const { outcome, page } = await runFund(
        "phoenix",
        env,
        { networkIdleError: true },
        {
          onOtpNeeded: async () => "111111",
          onProgress: (step) => progress.push(step),
        },
      );

      expect(outcome.success).toBe(true);
      expect(outcome.accounts).toHaveLength(1);
      expect(outcome.accounts[0]).toMatchObject({
        accountNumber: "12345",
        label: "הפניקס - קרן פנסיה",
        balance: 1000,
        currency: "ILS",
      });
      expect(outcome.accounts[0].details).toMatchObject({ provider: "הפניקס" });
      expect(page.navigations).toHaveLength(1);
      expect(progress).toEqual(["login", "otp", "balances"]);
    });

    it("navigates to /savings when the tab link is missing", async () => {
      const { outcome, page } = await runFund(
        "phoenix",
        phoenixEnv({ savingsLink: false }),
        {},
        { onOtpNeeded: async () => "111111" },
      );

      expect(outcome.success).toBe(true);
      expect(page.navigations).toContain("https://my.fnx.co.il/savings");
    });

    it("returns no data when the savings table never appears", async () => {
      const { outcome } = await runFund(
        "phoenix",
        phoenixEnv({ savingsText: false }),
        {},
        { onOtpNeeded: async () => "111111" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionNoData);
    });

    it("returns no data when the savings table is empty", async () => {
      const { outcome } = await runFund(
        "phoenix",
        phoenixEnv({ cards: false }),
        {},
        { onOtpNeeded: async () => "111111" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionNoData);
    });

    it("reports an incomplete table when a card has no savings amount", async () => {
      const { outcome } = await runFund(
        "phoenix",
        phoenixEnv({ incomplete: true }),
        {},
        { onOtpNeeded: async () => "111111" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionIncomplete);
    });

    it("fails the login when the signed-in screen never shows", async () => {
      const { outcome } = await runFund(
        "phoenix",
        phoenixEnv({ appMarker: false }),
        {},
        { onOtpNeeded: async () => "111111" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionLoginFailed);
    });
  });

  describe("Excellence", () => {
    const CSV = ["שם נייר,סימול,כמות,שווי (₪),עלות,מטבע", 'נייר א,AAA,10,"1,000",800,ILS'].join(
      "\n",
    );

    function excellenceEnv(
      options: {
        text?: string;
        loginFields?: boolean;
        otp?: boolean;
        popup?: FakeElement;
        directExport?: boolean;
        exactExport?: boolean;
        menu?: boolean;
      } = {},
    ) {
      return makeEnv((env) => {
        env.window.location = {
          pathname: "/app/home",
          hostname: "extradepro.xnes.co.il",
          href: "https://extradepro.xnes.co.il/app/home",
        };
        env.document.body.innerText = options.text ?? "שווי תיק\nיתרה לפעילות 12,345";
        if (options.loginFields !== false)
          env.document.body.append(
            input({ id: "login-input" }),
            input({ id: "password-input" }),
            button("כניסה"),
          );
        if (options.otp) env.document.body.append(input({ placeholder: "קוד" }), button("אישור"));
        if (options.popup) env.document.body.append(options.popup);
        if (options.directExport) env.document.body.append(button("יצוא לאקסל"));
        if (options.exactExport) env.document.body.append(button("יצוא"));
        if (options.menu) env.document.body.append(button("תפריט", { id: "menu-button" }));
      });
    }

    function downloadWriter(bytes: Buffer | string) {
      let directory = "";
      return {
        get directory() {
          return directory;
        },
        onCdpSend: (method: string, params: Record<string, unknown>) => {
          expect(method).toBe("Browser.setDownloadBehavior");
          expect(params.behavior).toBe("allow");
          directory = String(params.downloadPath);
          fs.writeFileSync(nodePath.join(directory, "export.csv"), bytes);
        },
      };
    }

    it("exports through the direct button, reads the real statement and removes the temp folder", async () => {
      const writer = downloadWriter(CSV);
      const progress: string[] = [];
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ directExport: true, exactExport: true }),
        { onCdpSend: writer.onCdpSend },
        { onProgress: (step) => progress.push(step) },
      );

      expect(outcome.success).toBe(true);
      expect(outcome.accounts).toHaveLength(2);
      expect(outcome.accounts[0]).toMatchObject({
        accountNumber: "AAA",
        label: "אקסלנס - נייר א",
        balance: 1000,
        currency: "ILS",
        assetType: "stock",
        quantity: 10,
        costBasis: 800,
        liquid: true,
      });
      expect(outcome.accounts[1]).toMatchObject({
        accountNumber: "available-cash",
        balance: 12345,
        assetType: "cash",
      });
      expect(progress).toEqual(["login", "export"]);
      expect(writer.directory).not.toBe("");
      expect(fs.existsSync(writer.directory)).toBe(false);
    });

    it("opens the menu when the export action is hidden behind it", async () => {
      const writer = downloadWriter(CSV);
      const env = excellenceEnv({ menu: true, exactExport: true });
      env.onElementClick = (clicked) => {
        if (clicked.textContent === "תפריט") env.document.body.append(button("יצוא לאקסל"));
      };
      const { outcome } = await runFund("excellence", env, { onCdpSend: writer.onCdpSend }, {});

      expect(outcome.success).toBe(true);
    });

    it("dismisses popups before exporting", async () => {
      const writer = downloadWriter(CSV);
      const popup = button("הבנתי");
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ popup, directExport: true, exactExport: true }),
        { onCdpSend: writer.onCdpSend },
        {},
      );

      expect(outcome.success).toBe(true);
      expect(popup.clicked).toBe(3);
    });

    it("answers an optional OTP when the site asks for one", async () => {
      const writer = downloadWriter(CSV);
      const otp = vi.fn(async () => "987654");
      const progress: string[] = [];
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ otp: true, directExport: true, exactExport: true }),
        { onCdpSend: writer.onCdpSend },
        {
          onOtpNeeded: otp,
          onProgress: (step) => progress.push(step),
        },
      );

      expect(outcome.success).toBe(true);
      expect(otp).toHaveBeenCalledTimes(1);
      expect(progress).toEqual(["login", "otp", "export"]);
    });

    it("fails the login when the portfolio screen never loads", async () => {
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ text: "welcome", loginFields: false }),
        {},
        {},
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionLoginFailed);
    });

    it("fails the export when the exact export control is missing", async () => {
      const writer = downloadWriter(CSV);
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ directExport: true }),
        { onCdpSend: writer.onCdpSend },
        {},
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionExportFailed);
      expect(fs.existsSync(writer.directory)).toBe(false);
    });

    it("fails the export when no file arrives", async () => {
      let directory = "";
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ directExport: true, exactExport: true }),
        {
          onCdpSend: (_method, params) => {
            directory = String(params.downloadPath);
          },
        },
        {},
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionExportFailed);
      expect(directory).not.toBe("");
      expect(fs.existsSync(directory)).toBe(false);
    });

    it("fails the export when the downloaded file cannot be read", async () => {
      const writer = downloadWriter("%PDF-1.7\nnot really a statement");
      const { outcome } = await runFund(
        "excellence",
        excellenceEnv({ directExport: true, exactExport: true }),
        { onCdpSend: writer.onCdpSend },
        {},
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionExportFailed);
      expect(fs.existsSync(writer.directory)).toBe(false);
    });
  });

  describe("Harel", () => {
    function frameWithCards(cards: FakeElement[], options: PageOptions = {}): FakeFrame {
      const frameEnv = makeEnv((env) => env.document.body.append(...cards));
      return new FakeFrame(
        "https://www.harel-group.co.il/apps.client-view/client-view",
        frameEnv,
        options,
      );
    }

    function harelEnv(options: { href?: string; marker?: boolean } = {}) {
      return makeEnv((env) => {
        const href =
          options.href ?? "https://www.harel-group.co.il/client-view/Pages/client-view.aspx";
        env.window.location = {
          href,
          pathname: new URL(href).pathname,
          hostname: "www.harel-group.co.il",
        };
        env.document.body.append(
          button("כניסה לאזור האישי"),
          input({ id: "idUser" }),
          input({ id: "phone" }),
          button("שלח"),
          input({ placeholder: "קוד" }),
          button("אישור"),
        );
        if (options.marker) env.document.body.append(element("div", { id: "client-view" }));
      });
    }

    it("signs in, navigates to the client view and reads the cards from the iframe", async () => {
      const env = harelEnv();
      const frame = frameWithCards([element("div", { text: "קרן פנסיה ₪ 1,234" })]);
      const progress: string[] = [];
      const save = vi.fn(async () => {});
      const { outcome, page } = await runFund(
        "harel",
        env,
        { frames: [frame] },
        {
          onOtpNeeded: async () => "222222",
          onProgress: (step) => progress.push(step),
          session: { load: async () => null, save },
          connectionId: "harel-1",
        },
      );

      expect(outcome.success).toBe(true);
      expect(outcome.accounts).toHaveLength(1);
      expect(outcome.accounts[0]).toMatchObject({
        accountNumber: "קרן פנסיה",
        label: "הראל - קרן פנסיה",
        balance: 1234,
      });
      expect(progress).toEqual(["login", "otp", "balances"]);
      expect(page.navigations).toContain(
        "https://www.harel-group.co.il/personal-info/my-harel/Pages/client-view.aspx",
      );
      expect(save).toHaveBeenCalledWith("harel-1", expect.any(Array));
    });

    it("skips the client-view navigation when already there", async () => {
      const env = harelEnv();
      const frame = frameWithCards([element("div", { text: "קופת גמל ₪ 500" })]);
      const { outcome, page } = await runFund(
        "harel",
        env,
        {
          frames: [frame],
          onGoto: (url, current) => {
            if (url.includes("Login.aspx"))
              current.urlValue =
                "https://www.harel-group.co.il/personal-info/my-harel/Pages/client-view.aspx";
          },
        },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(true);
      expect(page.navigations).toHaveLength(1);
    });

    it("survives a failed client-view navigation and reads the main frame", async () => {
      const env = harelEnv();
      env.document.body.append(element("div", { text: "קרן השתלמות ₪ 1,000" }));
      const { outcome } = await runFund(
        "harel",
        env,
        {
          frames: [new FakeFrame("https://www.harel-group.co.il/other", makeEnv(), {})],
          gotoError: (url) => (url.includes("client-view.aspx") ? new Error("aborted") : undefined),
        },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(true);
    });

    it("accepts the my-harel URL as a signed-in marker", async () => {
      const env = harelEnv({ href: "https://www.harel-group.co.il/my-harel/home" });
      const frame = frameWithCards([element("div", { text: "קרן פנסיה ₪ 10" })]);
      const { outcome } = await runFund(
        "harel",
        env,
        { frames: [frame] },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(true);
    });

    it("accepts the #client-view element as a signed-in marker", async () => {
      const env = harelEnv({
        href: "https://www.harel-group.co.il/Pages/login-Page/Login.aspx",
        marker: true,
      });
      const frame = frameWithCards([element("div", { text: "קרן פנסיה ₪ 10" })]);
      const { outcome } = await runFund(
        "harel",
        env,
        { frames: [frame] },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(true);
    });

    it("fails the login when none of the signed-in markers show", async () => {
      const env = harelEnv({
        href: "https://www.harel-group.co.il/Pages/login-Page/Login.aspx",
      });
      const { outcome } = await runFund(
        "harel",
        env,
        { frames: [frameWithCards([])] },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionLoginFailed);
    });

    it("returns no data when the client view has no money cards", async () => {
      const env = harelEnv();
      const { outcome } = await runFund(
        "harel",
        env,
        { frames: [frameWithCards([])] },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionNoData);
    });

    it("keeps polling after a frame read fails and then returns no data", async () => {
      const env = harelEnv();
      const { outcome } = await runFund(
        "harel",
        env,
        {
          frames: [
            frameWithCards([element("div", { text: "קרן פנסיה ₪ 10" })], {
              frameEvaluateError: new Error("frame detached"),
            }),
          ],
        },
        { onOtpNeeded: async () => "222222" },
      );

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toBe(SYNC_ERRORS.pensionNoData);
    });
  });

  describe("browser lifecycle and configuration", () => {
    it("honours the headful and no-sandbox environment flags", async () => {
      process.env.PENSION_SCRAPERS_HEADFUL = "1";
      process.env.PENNY_DISABLE_CHROMIUM_SANDBOX = "1";
      const env = makeEnv((current) => {
        current.window.location = {
          href: "https://www.harel-group.co.il/Pages/login-Page/Login.aspx",
          pathname: "/Pages/login-Page/Login.aspx",
          hostname: "www.harel-group.co.il",
        };
      });
      const { outcome } = await runFund("harel", env, {}, { headless: undefined });
      const launchArgs = launch.mock.calls[0][0] as {
        headless: boolean;
        defaultViewport: unknown;
        args: string[];
      };

      expect(outcome.success).toBe(false);
      expect(launchArgs.headless).toBe(false);
      expect(launchArgs.defaultViewport).toBeNull();
      expect(launchArgs.args).toContain("--no-sandbox");
      expect(launchArgs.args).toContain("--disable-setuid-sandbox");
      expect(launchArgs.args).toContain("--window-size=1280,960");
    });

    it("honours the alternate no-sandbox flag", async () => {
      process.env.PENSION_SCRAPERS_NO_SANDBOX = "1";
      const env = makeEnv((current) => {
        current.window.location = {
          href: "https://www.harel-group.co.il/Pages/login-Page/Login.aspx",
          pathname: "/Pages/login-Page/Login.aspx",
          hostname: "www.harel-group.co.il",
        };
      });
      await runFund("harel", env, {}, {});
      const launchArgs = launch.mock.calls[0][0] as { args: string[] };

      expect(launchArgs.args).toContain("--no-sandbox");
      expect(launchArgs.args).not.toContain("--window-size=1280,960");
    });

    it("ignores cookie, session and close failures while still returning the outcome", async () => {
      const env = makeEnv((current) => {
        current.window.location = {
          pathname: "/dashboard",
          hostname: "online.as-invest.co.il",
          href: "https://online.as-invest.co.il/dashboard",
        };
        current.document.body.append(
          input({ placeholder: "ת.ז" }),
          input({ placeholder: "טלפון" }),
          button("שלחו לי סיסמה"),
          input({ placeholder: "קוד" }),
          button("אישור"),
          element(
            "div",
            { className: "cases-box" },
            element("div", { className: "account-number", text: "1" }),
            element("div", { className: "amount", text: "₪ 50" }),
          ),
        );
      });
      const { outcome, browser } = await runFund(
        "altshuler",
        env,
        { setCookieError: true, closeError: true },
        {
          onOtpNeeded: async () => "123456",
          session: {
            load: async () => [{ name: "sid", value: "1" }],
            save: async () => {
              throw new Error("save failed");
            },
          },
        },
      );

      expect(outcome.success).toBe(true);
      expect(browser.closeCalls).toBe(1);
    });

    it("ignores a rejecting session load", async () => {
      const env = makeEnv((current) => {
        current.window.location = {
          pathname: "/dashboard",
          hostname: "online.as-invest.co.il",
          href: "https://online.as-invest.co.il/dashboard",
        };
        current.document.body.append(
          input({ placeholder: "ת.ז" }),
          input({ placeholder: "טלפון" }),
          button("שלחו לי סיסמה"),
          input({ placeholder: "קוד" }),
          button("אישור"),
          element(
            "div",
            { className: "cases-box" },
            element("div", { className: "account-number", text: "1" }),
            element("div", { className: "amount", text: "₪ 50" }),
          ),
        );
      });
      const { outcome, browser } = await runFund(
        "altshuler",
        env,
        {},
        {
          onOtpNeeded: async () => "123456",
          session: {
            load: async () => {
              throw new Error("store unavailable");
            },
            save: async () => {},
          },
        },
      );

      expect(outcome.success).toBe(true);
      expect(browser.setCookies).toHaveLength(0);
    });

    it("turns a new-page failure into an unexpected-failure result and closes the browser", async () => {
      const { outcome, browser } = await runFund("harel", makeEnv(), { newPageError: true }, {});

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain(SYNC_ERRORS.pensionUnexpected);
      expect(browser.closeCalls).toBe(1);
    });

    it("does not leak a password echoed by the browser", async () => {
      const env = makeEnv();
      const scene = makeScene(env, { newPageError: true });
      scene.browser.newPage = async () => {
        throw new Error("login failed password=SuperSecret12345 email person@example.com");
      };
      const pending = scrapeCustom("harel", makeArgs({ fundId: "harel" }));
      await vi.runAllTimersAsync();
      const outcome = await pending;

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain("password=[redacted]");
      expect(outcome.errorMessage).toContain("[email]");
      expect(outcome.errorMessage).not.toContain("SuperSecret12345");
      expect(outcome.errorMessage).not.toContain("person@example.com");
      expect(scene.browser.closeCalls).toBe(1);
    });
  });
});
