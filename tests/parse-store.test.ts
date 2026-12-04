import { describe, expect, it } from "vitest";
import { deleteParse, getParse, putParse } from "@/server/lib/import/parse-store";

const stored = (fileName: string) => ({ workspaceId: 1, fileName }) as never;

describe("import parse store", () => {
  it("keeps at most ten parses and evicts the oldest", () => {
    const ids = Array.from({ length: 12 }, (_, index) => putParse(stored(`file-${index}`)));

    expect(getParse(ids[0], 1)).toBeNull();
    expect(getParse(ids[1], 1)).toBeNull();
    expect(getParse(ids[2], 1)?.fileName).toBe("file-2");
    expect(getParse(ids[11], 1)?.fileName).toBe("file-11");
  });

  it("scopes a parse to its workspace and deletes it on save", () => {
    const id = putParse(stored("mine"));

    expect(getParse(id, 2)).toBeNull();
    expect(getParse(id, 1)?.fileName).toBe("mine");
    deleteParse(id);
    expect(getParse(id, 1)).toBeNull();
  });
});
