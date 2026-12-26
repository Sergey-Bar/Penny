import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const localeState = vi.hoisted(() => ({ current: "he" }));

vi.mock("next-intl", () => ({
  useLocale: () => localeState.current,
  useTranslations: (namespace?: string) => (key: string) =>
    namespace ? `${namespace}.${key}` : key,
}));

import { useSyncErrorText } from "@/hooks/use-sync-error-text";

describe("useSyncErrorText localized fallback", () => {
  it("translates unknown English text in Russian and French, and keeps it in English", () => {
    localeState.current = "ru";
    const { result, rerender } = renderHook(() => useSyncErrorText());
    expect(result.current("Bank is down")).toEqual({
      message: "syncErrors.unknown",
      detail: "Bank is down",
    });

    localeState.current = "fr";
    rerender();
    expect(result.current("Bank is down")).toEqual({
      message: "syncErrors.unknown",
      detail: "Bank is down",
    });

    localeState.current = "en";
    rerender();
    expect(result.current("Bank is down")).toEqual({
      message: "Bank is down",
      detail: null,
    });
  });
});
