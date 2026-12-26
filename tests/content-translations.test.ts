import { describe, expect, it } from "vitest";
import { ARTICLES, pick, TOPIC_LABEL } from "@/content/learn";
import { uiText } from "@/content/ui-text";
import { aliyahTimeline } from "@/lib/aliyah-timeline";
import * as stages from "@/lib/life-stages";
import { TIPS } from "@/lib/tips";

type Text = { he: string; en: string };

function texts(value: unknown, out: Text[] = []): Text[] {
  if (!value || typeof value !== "object") return out;
  const v = value as Record<string, unknown>;
  if (typeof v.he === "string" && typeof v.en === "string") out.push(v as Text);
  else Object.values(v).forEach((x) => texts(x, out));
  return out;
}

describe.each(["ru", "fr"])("content in %s", (locale) => {
  const missing = (list: Text[], say: (t: Text, l: string) => string) =>
    list.filter((t) => t.en.length > 14 && say(t, locale) === t.en).map((t) => t.en);

  it("covers every article", () => {
    expect(missing(texts([ARTICLES, TOPIC_LABEL]), pick)).toEqual([]);
  });

  it("covers life stages, tips and aliyah windows", () => {
    const tips = TIPS.flatMap((t) => [
      { he: t.he.title, en: t.en.title },
      { he: t.he.body, en: t.en.body },
    ]);
    const aliyah = aliyahTimeline("2026-01-01", "2026-06-01").map((x) => x.label);
    expect(missing([...texts({ ...stages }), ...tips, ...aliyah], uiText)).toEqual([]);
  });
});

it("shows Hebrew to Hebrew readers and falls back to English", () => {
  expect(uiText({ he: "א", en: "not translated" }, "he")).toBe("א");
  expect(uiText({ he: "א", en: "not translated" }, "ru")).toBe("not translated");
});
