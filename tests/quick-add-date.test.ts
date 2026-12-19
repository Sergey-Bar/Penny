import { describe, expect, it } from "vitest";
import { parseBankSms } from "@/lib/quick-add";

describe("parseBankSms date", () => {
  const sms = (date: string) =>
    `בוצעה עסקה בכרטיסך המסתיים ב-1234 בסך 50 ש"ח בבית העסק שופרסל בתאריך ${date}`;

  it("keeps a real date", () => {
    expect(parseBankSms(sms("15/11/2026"), "2026-12-19")?.date).toBe("2026-11-15");
  });

  it("falls back to today for an impossible date", () => {
    expect(parseBankSms(sms("31/02/2026"), "2026-12-19")?.date).toBe("2026-12-19");
    expect(parseBankSms(sms("29/02/2026"), "2026-12-19")?.date).toBe("2026-12-19");
    expect(parseBankSms(sms("29/02/2028"), "2028-12-19")?.date).toBe("2028-02-29");
  });
});
