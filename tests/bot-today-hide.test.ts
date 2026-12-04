import { describe, expect, it } from "vitest";
import { agendaCard } from "@/server/bot/today";

const digest = {
  agenda: [{ date: "2026-12-10", title: "Bill", source: "leumi", amount: 1234.5 }],
} as never;

describe("agendaCard", () => {
  it("shows the amount normally", () => {
    expect(agendaCard(digest, false).text).toContain("1,235");
  });

  it("hides the amount when amounts are hidden in Telegram", () => {
    const text = agendaCard(digest, true).text;
    expect(text).not.toContain("1,235");
    expect(text).toContain("Bill");
  });
});
