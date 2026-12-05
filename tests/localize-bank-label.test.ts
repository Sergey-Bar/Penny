import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  accountLabel,
  localizeBankLabel,
  translateCategoryName,
  translateCredentialField,
  translateProviderBlurb,
  translateProviderName,
  useFormatterLabels,
} from "@/lib/i18n-data";
import he from "@/i18n/messages/he.json";

type Translator = Parameters<typeof translateCategoryName>[1];

const tBanks = ((key: string) =>
  (key
    .split(".")
    .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], he.banks) as string) ??
  key) as unknown as Translator;

const translator = (messages: Record<string, string> = {}) => {
  const fn = ((key: string) => messages[key] ?? key) as ((key: string) => string) & {
    has?: (key: string) => boolean;
  };
  fn.has = (key: string) => key in messages;
  return fn as unknown as Translator;
};

describe("localizeBankLabel", () => {
  it("puts a server label's bank name in Hebrew and keeps the last four digits", () => {
    expect(localizeBankLabel("Bank Hapoalim · 0001", tBanks)).toBe("הפועלים · 0001");
  });
  it("leaves a label it does not recognise as it is", () => {
    expect(localizeBankLabel("Cash", tBanks)).toBe("Cash");
  });
  it("keeps any segments after the bank name and number", () => {
    expect(localizeBankLabel("Bank Hapoalim · 0001 · savings", tBanks)).toBe(
      `${tBanks("hapoalim.name")} · 0001 · savings`,
    );
  });
});

describe("translate helpers", () => {
  it("returns a translated category name and falls back to the stored name", () => {
    expect(translateCategoryName("Food", translator({ Food: "אוכל" }))).toBe("אוכל");
    expect(translateCategoryName("Food", translator())).toBe("Food");
    expect(translateCategoryName("Food", translator({ Food: "" }))).toBe("Food");
    expect(
      translateCategoryName("Food", (() => {
        throw new Error("missing");
      }) as never),
    ).toBe("Food");
  });

  it("translates provider names and blurbs, using the fallback on a miss", () => {
    const provider = translator({ "leumi.name": "לאומי", "leumi.blurb": "הבנק שלי" });

    expect(translateProviderName("leumi", "Leumi", provider)).toBe("לאומי");
    expect(translateProviderBlurb("leumi", "My bank", provider)).toBe("הבנק שלי");
    expect(translateProviderName("missing", "Missing Bank", provider)).toBe("Missing Bank");
    expect(translateProviderBlurb("missing", "Missing blurb", provider)).toBe("Missing blurb");
    expect(translateProviderName("leumi", "Leumi", translator())).toBe("Leumi");
    expect(
      translateProviderBlurb("leumi", "Fallback", (() => {
        throw new Error("missing");
      }) as never),
    ).toBe("Fallback");
  });

  it("maps the bank-specific password and placeholder fields", () => {
    const fields = translator({
      "fields.isracardPassword.label": "סיסמת ישראכרט",
      "fields.isracardPassword.hint": "4 ספרות",
      "fields.oneZeroPassword.label": "סיסמת וואן זירו",
      "fields.username.label": "שם משתמש",
      "fields.username.placeholder": "הקלידו שם",
      "fields.num.leumiPlaceholder": "מספר חשבון",
    });

    expect(
      translateCredentialField(
        "isracard",
        { key: "password", label: "Password", hint: "4 digits" },
        fields,
      ),
    ).toEqual({ label: "סיסמת ישראכרט", placeholder: undefined, hint: "4 ספרות" });
    expect(
      translateCredentialField("oneZero", { key: "password", label: "Password" }, fields),
    ).toEqual({ label: "סיסמת וואן זירו", placeholder: undefined, hint: undefined });
    expect(
      translateCredentialField(
        "leumi",
        { key: "num", label: "Account", placeholder: "123" },
        fields,
      ),
    ).toEqual({ label: "Account", placeholder: "מספר חשבון", hint: undefined });
    expect(
      translateCredentialField(
        "leumi",
        { key: "username", label: "User", placeholder: "user" },
        fields,
      ),
    ).toEqual({ label: "שם משתמש", placeholder: "הקלידו שם", hint: undefined });
  });

  it("keeps the English field text when a translation is missing", () => {
    expect(
      translateCredentialField(
        "isracard",
        { key: "password", label: "Password", placeholder: "····", hint: "Hint" },
        translator(),
      ),
    ).toEqual({ label: "Password", placeholder: "····", hint: "Hint" });
  });
});

describe("accountLabel", () => {
  it("localizes a synced account name and keeps its last four digits", () => {
    const expectedBank = tBanks("hapoalim.name");

    expect(accountLabel({ name: "Bank Hapoalim · 0001", provider: "hapoalim" }, tBanks)).toBe(
      `${expectedBank} · 0001`,
    );
    expect(accountLabel({ name: "Bank Hapoalim", provider: "hapoalim" }, tBanks)).toBe(
      expectedBank,
    );
  });

  it("leaves manual assets and unknown providers alone", () => {
    expect(accountLabel({ name: "My savings" }, tBanks)).toBe("My savings");
    expect(accountLabel({ name: "Bank Hapoalim · 0001", provider: "unknown" }, tBanks)).toBe(
      "Bank Hapoalim · 0001",
    );
    expect(
      accountLabel({ name: "Bank Hapoalim · 0001", provider: "hapoalim" }, (() => {
        throw new Error("missing");
      }) as never),
    ).toBe("Bank Hapoalim · 0001");
  });
});

describe("useFormatterLabels", () => {
  it("returns formatter labels from the formatters namespace", () => {
    function Labels() {
      const labels = useFormatterLabels();
      return createElement(
        "span",
        null,
        [
          labels.never,
          labels.justNow,
          labels.minute(2),
          labels.hour(3),
          labels.day(4),
          labels.week(5),
          labels.monthAgo(6),
        ].join("|"),
      );
    }

    const markup = renderToStaticMarkup(createElement(Labels));
    for (const key of [
      "formatters.neverSynced",
      "formatters.justNow",
      "formatters.minutesAgoShort",
      "formatters.hoursAgoShort",
      "formatters.daysAgoShort",
      "formatters.weeksAgoShort",
      "formatters.monthsAgoShort",
    ]) {
      expect(markup).toContain(key);
    }
  });
});
