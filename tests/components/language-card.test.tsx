import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LanguageCard } from "@/components/settings/language-card";
import { createTestQueryClient, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("LanguageCard", () => {
  it("invalidates the localized suggestions feed after a language change", async () => {
    stubFetch((input) => {
      if (String(input).startsWith("/api/settings")) return jsonResponse({ language: "he" });
      return jsonResponse({});
    });
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderWithQuery(<LanguageCard />, { client });

    const english = await screen.findByRole("radio", { name: /languageEnglish/ });
    await userEvent.click(english);

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["suggestions"] }));
  });
});
