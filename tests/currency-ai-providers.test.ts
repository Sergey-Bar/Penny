import { afterEach, describe, expect, it } from "vitest";
import { getDisplayBase, resetDisplayBase, setDisplayBase, shekels } from "@/lib/money";
import {
  allCurrencies,
  baseCurrency,
  convert,
  convertedTotal,
  currencyDecimals,
  currencyInfo,
  isKnownCurrency,
  parseCustomCurrency,
  rateOf,
} from "@/lib/currencies";
import {
  AI_PRESETS,
  bedrockEndpoint,
  geminiEndpoint,
  openAICompatibleEndpoint,
  presetById,
  providerOptions,
  redactAIConfig,
  requiresConsent,
  resolveAIConfig,
  vertexEndpoint,
} from "@/lib/ai-providers";

describe("currencies", () => {
  it("lists ISO currencies plus crypto and metals with correct decimals", () => {
    const list = allCurrencies();
    expect(list.length).toBeGreaterThan(100);
    expect(list.some((currency) => currency.code === "ILS")).toBe(true);
    expect(list.some((currency) => currency.code === "BTC")).toBe(true);
    expect(list.some((currency) => currency.code === "XAU")).toBe(true);
    expect(currencyDecimals("JPY")).toBe(0);
    expect(currencyDecimals("KWD")).toBe(3);
    expect(currencyDecimals("USD")).toBe(2);
    expect(currencyDecimals("BTC")).toBe(8);
    expect(currencyDecimals("USDT")).toBe(6);
    expect(currencyDecimals("USDC")).toBe(6);
    expect(currencyInfo("usd")?.code).toBe("USD");
    expect(isKnownCurrency("ZZZ")).toBe(false);
  });

  it("converts through ILS rates and reports a missing rate instead of zero", () => {
    const rates = { USD: 3.7, EUR: 4.0 };
    expect(convert(100, "USD", "ILS", rates).amount).toBe(370);
    expect(convert(370, "ILS", "USD", rates).amount).toBe(100);
    expect(convert(100, "GBP", "ILS", rates)).toEqual({
      amount: null,
      native: 100,
      noRate: true,
    });
    expect(rateOf("ILS", rates)).toBe(1);
    expect(rateOf("GBP", rates)).toBeNull();
  });

  it("lets a manual override win for its date", () => {
    const rates = { USD: 3.7 };
    const overrides = [{ currency: "USD", date: "2026-12-08", rate: 3.5 }];
    expect(rateOf("USD", rates, overrides, "2026-12-08")).toBe(3.5);
    expect(rateOf("USD", rates, overrides, "2026-12-07")).toBe(3.7);
  });

  it("keeps the total consistent when the base switches", () => {
    const rates = { USD: 3.7, EUR: 4.0 };
    const rows = [
      { amount: 100, currency: "USD" },
      { amount: 50, currency: "EUR" },
    ];
    const inIls = convertedTotal(rows, "ILS", rates);
    const inUsd = convertedTotal(rows, "USD", rates);
    expect(inIls.total).toBe(570);
    expect(inUsd.total).toBeCloseTo(570 / 3.7, 2);
    const missing = convertedTotal([{ amount: 10, currency: "GBP" }], "ILS", rates);
    expect(missing.total).toBe(0);
    expect(missing.missing).toEqual(["GBP"]);
  });

  it("accepts a custom currency with a manual rate and validates it", () => {
    expect(baseCurrency("usd")).toBe("USD");
    expect(baseCurrency("ZZZ")).toBe("ILS");
    const custom = parseCustomCurrency({
      code: "points",
      name: "Loyalty points",
      decimals: 0,
      symbol: "pt",
    });
    expect(custom).toMatchObject({ code: "POINTS", decimals: 0, kind: "custom" });
    expect(parseCustomCurrency({ code: "USD", name: "Dollar" })).toContain("already a currency");
    expect(parseCustomCurrency({ code: "x", name: "x" })).toContain("2-8");
  });
});

describe("AI providers", () => {
  it("has 10+ presets and four provider families", () => {
    expect(AI_PRESETS.length).toBeGreaterThanOrEqual(10);
    const types = new Set(AI_PRESETS.map((preset) => preset.type));
    expect([...types]).toEqual(
      expect.arrayContaining(["openai_compatible", "gemini", "bedrock", "vertex"]),
    );
    expect(presetById("openrouter")?.baseUrl).toContain("openrouter.ai");
    expect(presetById("missing")).toBeNull();
    expect(providerOptions().length).toBe(AI_PRESETS.length);
  });

  it("marks local endpoints as no-consent and cloud endpoints as consent", () => {
    expect(requiresConsent("openai_compatible", "http://127.0.0.1:1234/v1")).toBe(false);
    expect(requiresConsent("openai_compatible", "http://localhost:8080/v1")).toBe(false);
    expect(requiresConsent("openai_compatible", "http://[::1]:8080/v1")).toBe(false);
    expect(requiresConsent("ollama", "http://localhost:11434")).toBe(false);
    expect(requiresConsent("gemini", "https://generativelanguage.googleapis.com")).toBe(true);
  });

  it("does not treat a localhost substring in a remote URL as local", () => {
    expect(requiresConsent("openai_compatible", "https://localhost.evil.com/v1")).toBe(true);
    expect(requiresConsent("openai_compatible", "https://evil.com/v1?next=localhost")).toBe(true);
    expect(requiresConsent("openai_compatible", "https://evil.com/127.0.0.1/v1")).toBe(true);
    expect(requiresConsent("openai_compatible", "https://localhost@evil.com/v1")).toBe(true);
    expect(requiresConsent("openai_compatible", "file://localhost/tmp/model")).toBe(true);
    expect(requiresConsent("openai_compatible", "not a url")).toBe(true);
  });

  it("resolves a preset without ever returning the key", () => {
    const config = resolveAIConfig({
      aiPreset: "groq",
      hasApiKey: true,
    });
    expect(config).toMatchObject({
      preset: "groq",
      type: "openai_compatible",
      model: "llama-3.1-70b-versatile",
      hasKey: true,
      local: false,
      consentRequired: true,
    });
    expect(JSON.stringify(config)).not.toContain("sk-");
    expect(redactAIConfig({ apiKey: "sk-secret", model: "x" })).toEqual({
      apiKey: "•••",
      model: "x",
    });
  });

  it("builds the endpoint for each provider family", () => {
    expect(openAICompatibleEndpoint("https://api.groq.com/openai/v1")).toBe(
      "https://api.groq.com/openai/v1/chat/completions",
    );
    expect(openAICompatibleEndpoint("https://x/v1/chat/completions")).toBe(
      "https://x/v1/chat/completions",
    );
    expect(
      geminiEndpoint("https://generativelanguage.googleapis.com/v1beta", "gemini-1.5-flash"),
    ).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent",
    );
    expect(bedrockEndpoint("us-east-1", "model/x")).toContain(
      "bedrock-runtime.us-east-1.amazonaws.com",
    );
    expect(vertexEndpoint("proj", "europe-west1", "gemini")).toContain(
      "projects/proj/locations/europe-west1",
    );
  });
});

describe("display base currency", () => {
  afterEach(() => resetDisplayBase());

  it("converts ILS amounts into the selected base and keeps the right decimals", () => {
    setDisplayBase({ code: "USD", rate: 3.7 });
    expect(shekels(370, "en")).toContain("100");
    expect(shekels(370, "en")).toContain("$");
    setDisplayBase({ code: "JPY", rate: 0.025 });
    expect(shekels(1_000, "en")).toContain("40,000");
    setDisplayBase({ code: "KWD", rate: 12 });
    expect(shekels(12, "en")).toMatch(/1[.,]000/);
  });

  it("falls back to ILS when the base has no rate", () => {
    setDisplayBase({ code: "USD", rate: 0 });
    expect(getDisplayBase()).toEqual({ code: "ILS", rate: 1, asOf: null });
    expect(shekels(100, "en")).toContain("₪");
  });
});
