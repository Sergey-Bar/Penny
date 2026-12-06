import { describe, expect, it } from "vitest";
import he from "../src/i18n/messages/he.json";

const value = (path: string): string => {
  let node: unknown = he;
  for (const part of path.split(".")) node = (node as Record<string, unknown>)[part];
  return node as string;
};

describe("Israeli financial glossary", () => {
  it("keeps the fixed product names", () => {
    expect(value("investments.type_pension")).toContain("פנסיה");
    expect(value("investments.type_provident")).toBe("קופת גמל");
    expect(value("freelance.studyFund")).toBe("קרן השתלמות");
    expect(value("freelance.points")).toContain("נקודות זיכוי");
    expect(value("business.vatTitle")).toContain("מע״מ");
  });

  it("does not use the common misspelling of pension", () => {
    const all = JSON.stringify(he);
    expect(all).not.toContain("פנסייה");
  });
});
