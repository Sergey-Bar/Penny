import { expect } from "vitest";

/** Text shown in French or Russian must be translated: not the English text, no Hebrew, right alphabet. */
export function expectTranslated(text: string, english: string, locale: "fr" | "ru") {
  expect(text).not.toBe(english);
  expect(text).not.toMatch(/[\u0590-\u05FF]/);
  if (locale === "ru") expect(text).toMatch(/[а-яё]/i);
  else expect(text).not.toMatch(/[а-яё]/i);
}
