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

describe("custom pension scrapers coverage", () => {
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

  function altshulerEnv(cardOptions: { amount?: string; track?: string; account?: string } = {}) {
    return makeEnv((env) => {
      env.window.location = {
        pathname: "/dashboard",
        hostname: "online.as-invest.co.il",
        href: "https://online.as-invest.co.il/dashboard",
      };
      env.document.body.append(
        input({ placeholder: "\u05ea.\u05d6" }),
        input({ placeholder: "\u05d8\u05dc\u05e4\u05d5\u05df" }),
        button("\u05e9\u05dc\u05d7\u05d5 \u05dc\u05d9 \u05e1\u05d9\u05e1\u05de\u05d4"),
        input({ placeholder: "\u05e7\u05d5\u05d3" }),
        button("\u05d0\u05d9\u05e9\u05d5\u05e8"),
        element(
          "div",
          { className: "cases-box" },
          element("div", {
            className: "account-number",
            text: cardOptions.account ?? "12-345-678",
          }),
          element("div", {
            className: "tracks",
            text: `\u05e9\u05dd \u05d4\u05de\u05e1\u05dc\u05d5\u05dc: ${cardOptions.track ?? "\u05de\u05e1\u05dc\u05d5\u05dc \u05db\u05dc\u05dc\u05d9"}`,
          }),
          element("div", { className: "amount", text: cardOptions.amount ?? "\u20aa 1,234.50" }),
        ),
      );
    });
  }

  function phoenixEnv() {
    return makeEnv((env) => {
      env.window.location = {
        pathname: "/",
        hostname: "my.fnx.co.il",
        href: "https://my.fnx.co.il/",
      };
      env.document.body.innerText =
        '\u05e4\u05d9\u05e8\u05d5\u05d8 \u05de\u05d5\u05e6\u05e8\u05d9\u05dd\n\u05e1\u05d4"\u05db \u05d4\u05e9\u05e7\u05e2\u05d5\u05ea \u05d5\u05d7\u05e1\u05db\u05d5\u05e0\u05d5\u05ea';
      env.document.body.append(
        input({ placeholder: "\u05ea.\u05d6" }),
        input({ placeholder: "\u05d8\u05dc\u05e4\u05d5\u05df" }),
        button(
          "\u05e9\u05dc\u05d7\u05d5 \u05dc\u05d9 \u05e7\u05d5\u05d3 \u05db\u05e0\u05d9\u05e1\u05d4",
        ),
        input({ placeholder: "\u05e7\u05d5\u05d3" }),
        button("\u05d0\u05d9\u05e9\u05d5\u05e8"),
        element("app-saving-item"),
        element("a", { attrs: { href: "/savings" } }),
      );
    });
  }

  function excellenceEnv(options: { directExport?: boolean; exactExport?: boolean } = {}) {
    return makeEnv((env) => {
      env.window.location = {
        pathname: "/app/home",
        hostname: "extradepro.xnes.co.il",
        href: "https://extradepro.xnes.co.il/app/home",
      };
      env.document.body.innerText =
        "\u05e9\u05d5\u05d5\u05d9 \u05ea\u05d9\u05e7\n\u05d9\u05ea\u05e8\u05d4 \u05dc\u05e4\u05e2\u05d9\u05dc\u05d5\u05ea 12,345";
      env.document.body.append(
        input({ id: "login-input" }),
        input({ id: "password-input" }),
        button("\u05db\u05e0\u05d9\u05e1\u05d4"),
      );
      if (options.directExport)
        env.document.body.append(button("\u05d9\u05e6\u05d5\u05d0 \u05dc\u05d0\u05e7\u05e1\u05dc"));
      if (options.exactExport) env.document.body.append(button("\u05d9\u05e6\u05d5\u05d0"));
    });
  }

  function harelEnv() {
    return makeEnv((env) => {
      env.window.location = {
        href: "https://www.harel-group.co.il/client-view/Pages/client-view.aspx",
        pathname: "/client-view/Pages/client-view.aspx",
        hostname: "www.harel-group.co.il",
      };
      env.document.body.append(
        button(
          "\u05db\u05e0\u05d9\u05e1\u05d4 \u05dc\u05d0\u05d6\u05d5\u05e8 \u05d4\u05d0\u05d9\u05e9\u05d9",
        ),
        input({ id: "idUser" }),
        input({ id: "phone" }),
        button("\u05e9\u05dc\u05d7"),
        input({ placeholder: "\u05e7\u05d5\u05d3" }),
        button("\u05d0\u05d9\u05e9\u05d5\u05e8"),
      );
    });
  }

  function frameWithCards(cards: FakeElement[], options: PageOptions = {}): FakeFrame {
    const frameEnv = makeEnv((env) => env.document.body.append(...cards));
    return new FakeFrame(
      "https://www.harel-group.co.il/apps.client-view/client-view",
      frameEnv,
      options,
    );
  }

  it("covers credential fallbacks for every scraper", async () => {
    const missing = await runFund(
      "altshuler",
      altshulerEnv(),
      {},
      {
        credentials: { id: undefined, phone: undefined },
      },
    );
    expect(missing.outcome.success).toBe(false);

    const missingPhoenix = await runFund(
      "phoenix",
      phoenixEnv(),
      {},
      {
        credentials: { id: undefined, phone: undefined },
      },
    );
    expect(missingPhoenix.outcome.success).toBe(false);

    const missingExcellence = await runFund(
      "excellence",
      excellenceEnv(),
      {},
      {
        credentials: { username: undefined, password: undefined },
      },
    );
    expect(missingExcellence.outcome.success).toBe(false);

    const missingHarel = await runFund(
      "harel",
      harelEnv(),
      {},
      {
        credentials: { id: undefined, phone: undefined },
      },
    );
    expect(missingHarel.outcome.success).toBe(false);
  });

  it("retries a non-Error context loss and skips hidden fields", async () => {
    const env = altshulerEnv();
    const firstInput = env.document.body.children.find(
      (child) => child.getAttribute("placeholder") === "\u05ea.\u05d6",
    ) as FakeElement;
    firstInput.rect.width = 0;
    env.document.body.append(input({ placeholder: "\u05ea.\u05d6" }));
    env.document.body.append(
      element("button", { attrs: { type: "submit" }, text: "", value: "go" }),
    );
    env.document.body.append(button("\u05d3\u05dc\u05d2"));
    env.document.body.append(element("button", { text: "" }));
    const target = env.document.body.children.find(
      (child) =>
        child.textContent ===
        "\u05e9\u05dc\u05d7\u05d5 \u05dc\u05d9 \u05e1\u05d9\u05e1\u05de\u05d4",
    ) as FakeElement;
    const decoy = button("\u05d0\u05d9\u05e9\u05d5\u05e8");
    env.document.body.append(decoy);
    env.document.elementAtPoint = target;

    const { outcome } = await runFund(
      "altshuler",
      env,
      {
        queryError: {
          selector: 'input[placeholder*="\u05ea.\u05d6"]',
          remaining: 1,
          error: "Execution context was destroyed" as unknown as Error,
        },
      },
      { onOtpNeeded: async () => "123456" },
    );
    expect(outcome.success).toBe(true);
    expect(decoy.clicked).toBe(0);
  });

  it("handles empty amount text, digit-box OTP, missing buttons and missing submit", async () => {
    const { outcome: emptyAmount } = await runFund(
      "altshuler",
      altshulerEnv({ amount: "" }),
      {},
      { onOtpNeeded: async () => "123456" },
    );
    expect(emptyAmount.success).toBe(false);

    const boxesEnv = altshulerEnv();
    boxesEnv.document.body.append(
      input({ attrs: { maxlength: "1" } }, { rect: { width: 0 } }),
      input({ attrs: { maxlength: "1" } }),
      input({ attrs: { maxlength: "1" } }),
      input({ attrs: { maxlength: "1" } }),
      input({ attrs: { maxlength: "1" } }),
    );
    const { outcome: digitOutcome } = await runFund(
      "altshuler",
      boxesEnv,
      {},
      { onOtpNeeded: async () => "1234" },
    );
    expect(digitOutcome.success).toBe(true);

    const boomEnv = altshulerEnv();
    const { outcome: boomOutcome } = await runFund(
      "altshuler",
      boomEnv,
      {
        queryError: {
          selector: 'input[maxlength="1"]',
          remaining: 1,
          error: new Error("otp query exploded"),
        },
      },
      { onOtpNeeded: async () => "123456" },
    );
    expect(boomOutcome.success).toBe(false);
    expect(boomOutcome.errorMessage).toContain("otp query exploded");

    const noButtonsEnv = altshulerEnv();
    (noButtonsEnv.document.body as unknown as { children: FakeElement[] }).children =
      noButtonsEnv.document.body.children.filter((child) => child.tagName !== "BUTTON");
    const { outcome: noButtons } = await runFund(
      "altshuler",
      noButtonsEnv,
      {},
      { onOtpNeeded: async () => "123456" },
    );
    expect(noButtons.success).toBe(false);

    const noSubmitEnv = altshulerEnv();
    (noSubmitEnv.document.body as unknown as { children: FakeElement[] }).children =
      noSubmitEnv.document.body.children.filter(
        (child) =>
          child.tagName !== "BUTTON" || child.textContent !== "\u05d0\u05d9\u05e9\u05d5\u05e8",
      );
    const { outcome: noSubmit, page } = await runFund(
      "altshuler",
      noSubmitEnv,
      {},
      { onOtpNeeded: async () => "123456" },
    );
    expect(noSubmit.success).toBe(true);
    expect(page.keys).toContain("Enter");
  });

  it("parses nested Phoenix cards, empty siblings, long names and missing account numbers", async () => {
    const env = phoenixEnv();
    const card = () =>
      element(
        "div",
        {},
        element("div", { text: "\u05de\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05df 12345" }),
        element("div", {
          text: "\u05e1\u05db\u05d5\u05dd \u05d7\u05d9\u05e1\u05db\u05d5\u05df \u20aa 1,000",
        }),
      );
    env.document.body.append(element("div"));
    env.document.body.append(
      element(
        "div",
        {},
        element("div", {
          text: "\u05e4\u05d9\u05e8\u05d5\u05d8 \u05de\u05d5\u05e6\u05e8\u05d9\u05dd",
        }),
        card(),
      ),
    );
    env.document.body.append(
      element("div", { text: "\u05e7\u05e8\u05df \u05e9\u05e0\u05d9\u05d4 2" }),
      element("div", {
        text: "\u05e4\u05d9\u05e8\u05d5\u05d8 \u05de\u05d5\u05e6\u05e8\u05d9\u05dd long",
      }),
      element("div", { text: "x".repeat(70) }),
      card(),
      element("div", { text: "\u05e7\u05e8\u05df \u05e9\u05dc\u05d9\u05e9\u05d9\u05ea 3" }),
      element("div", { text: "" }),
      card(),
    );
    env.document.body.append(
      element(
        "div",
        {},
        element("div", { text: "\u05de\u05e1\u05e4\u05e8 \u05d7\u05e9\u05d1\u05d5\u05df" }),
        element("div", {
          text: "\u05e1\u05db\u05d5\u05dd \u05d7\u05d9\u05e1\u05db\u05d5\u05df \u20aa 500",
        }),
      ),
    );
    const { outcome } = await runFund("phoenix", env, {}, { onOtpNeeded: async () => "111111" });
    expect(outcome.success).toBe(true);
  });

  it("covers hidden Excellence export controls, empty buttons and missing menus", async () => {
    const env = excellenceEnv();
    const hidden = button("\u05d9\u05e6\u05d5\u05d0 \u05dc\u05d0\u05e7\u05e1\u05dc", {
      rect: { width: 0 },
    });
    const wrapped = element(
      "div",
      { className: "cdk-visually-hidden" },
      button("\u05d9\u05e6\u05d5\u05d0 \u05dc\u05d0\u05e7\u05e1\u05dc"),
    );
    env.document.body.append(
      hidden,
      wrapped,
      element("button"),
      button("\u05d9\u05e6\u05d5\u05d0"),
    );
    const { outcome, page } = await runFund("excellence", env, {}, {});
    expect(outcome.success).toBe(false);

    const missingMenu = excellenceEnv({ exactExport: true });
    const { outcome: missing } = await runFund("excellence", missingMenu, {}, {});
    expect(missing.success).toBe(false);
    expect(page.navigations.length).toBeGreaterThan(0);
  });

  it("covers Harel card filtering edge cases", async () => {
    const env = harelEnv();
    const longText = `${"x".repeat(82)} \u20aa 10`;
    const wrapperChildren = Array.from({ length: 7 }, () => element("div", { text: "x" }));
    const frame = frameWithCards([
      element("div"),
      element("div", { text: longText }),
      element("div", { text: "\u05db\u05e8\u05d9\u05e1\u05d4 \u20aa 10" }, ...wrapperChildren),
      element("div", { text: "abc \u20aa" }),
      element("div", { text: "\u05e7\u05e8\u05df \u05e4\u05e0\u05e1\u05d9\u05d4 \u20aa 1,234" }),
    ]);
    const { outcome } = await runFund(
      "harel",
      env,
      { frames: [frame] },
      { onOtpNeeded: async () => "222222" },
    );
    expect(outcome.success).toBe(true);
    expect(outcome.accounts?.[0]?.balance).toBe(1234);
  });
});
