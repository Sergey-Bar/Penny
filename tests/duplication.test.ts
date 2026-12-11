import { describe, it, expect } from "vitest";
import { findDuplication, meaningfulLines } from "../scripts/qa/lib/duplication.mjs";

const block = Array.from(
  { length: 8 },
  (_, i) => `const value${i} = computeSomethingMeaningful(input${i});`,
).join("\n");

describe("duplication detector", () => {
  it("ignores comments, imports and short lines", () => {
    const lines = meaningfulLines(
      [
        "// a comment that is long enough to be ignored",
        "import { x } from './x';",
        "}",
        "x;",
        block,
      ].join("\n"),
    );
    expect(lines).toHaveLength(8);
  });

  it("flags an eight-line block copied into two files", () => {
    const result = findDuplication([
      { file: "src/a.ts", source: block },
      { file: "src/b.ts", source: `${block}\nconst unique = 1;` },
    ]);
    expect(result.ratio).toBe(1);
    expect(result.files.map((row) => row.file).sort()).toEqual(["src/a.ts", "src/b.ts"]);
    expect(result.blocks[0].files.sort()).toEqual(["src/a.ts", "src/b.ts"]);
  });

  it("does not flag a short repeated fragment", () => {
    const short = Array.from({ length: 8 }, () => "const x = 1;").join("\n");
    const result = findDuplication([
      { file: "src/a.ts", source: short },
      { file: "src/b.ts", source: short },
    ]);
    expect(result.ratio).toBe(0);
  });

  it("does not flag unrelated files", () => {
    const other = Array.from(
      { length: 8 },
      (_, i) => `const other${i} = differentWork(number${i});`,
    ).join("\n");
    const result = findDuplication([
      { file: "src/a.ts", source: block },
      { file: "src/b.ts", source: other },
    ]);
    expect(result.ratio).toBe(0);
  });
});
