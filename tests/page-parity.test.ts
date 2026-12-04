import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs module without types
import { applyAllowlist, diffParity, extractSentences, extractStructure } from "../scripts/lib/page-parity.mjs";

describe("page parity", () => {
  it("extracts headings, ids, hrefs, dialogs and data hooks", () => {
    const s = extractStructure(
      '<h2 id="a">כותרת</h2><a href="x.html">ק</a><dialog id="d"></dialog><div data-hub data-variant="hero"></div>',
    );
    expect(s.headings).toEqual(["כותרת"]);
    expect(s.ids).toEqual(expect.arrayContaining(["a", "d"]));
    expect(s.hrefs).toEqual(["x.html"]);
    expect(s.dialogs).toEqual(["d"]);
    expect(s.dataHooks).toEqual(expect.arrayContaining(["data-hub", "data-variant=hero"]));
  });

  it("sentences include aria-label and alt, skip scripts", () => {
    const s = extractSentences(
      '<p>שלום עולם. עוד משפט</p><img alt="תמונה"><button aria-label="סגירה"></button><script>var x="לא"</script>',
    );
    expect(s).toEqual(expect.arrayContaining(["שלום עולם", "עוד משפט", "תמונה", "סגירה"]));
    expect(s).not.toContain('var x="לא"');
  });

  it("diff reports what the candidate lost", () => {
    const d = diffParity("<h2>א</h2><p>משפט אחד. משפט שניים</p>", "<h2>א</h2><p>משפט אחד</p>");
    expect(d.missing).toEqual([{ kind: "sentence", value: "משפט שניים" }]);
  });

  it("restyled markup with same text passes", () => {
    const d = diffParity(
      "<section><h2>א</h2><p>טקסט</p></section>",
      '<div class="x"><h2 class="big">א</h2><span>טקסט</span></div>',
    );
    expect(d.missing).toEqual([]);
  });

  it("allowlist removes exactly matching items", () => {
    const missing = [
      { kind: "sentence", value: "a" },
      { kind: "sentence", value: "b" },
    ];
    expect(applyAllowlist(missing, [{ kind: "sentence", value: "a", reason: "r" }])).toEqual([
      { kind: "sentence", value: "b" },
    ]);
  });

  it("a decimal lost from the candidate is reported even if its digits appear elsewhere", () => {
    const d = diffParity("<p>ריבית 18.5%</p>", "<p>18</p><p>5%</p>");
    expect(d.missing).toEqual([{ kind: "sentence", value: "ריבית 18.5%" }]);
  });

  it("a sentence split into two paragraphs is reported", () => {
    const d = diffParity(
      '<p>קראו את <a href="x">המדריך</a> לפני ההתקנה</p>',
      '<p>קראו את המדריך</p><p>לפני ההתקנה</p>',
    );
    expect(d.missing).toContainEqual({ kind: "sentence", value: "קראו את המדריך לפני ההתקנה" });
  });
});
