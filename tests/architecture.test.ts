import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  boundaryViolations,
  domainOf,
  findRuntimeCycles,
  importsOf,
} from "../scripts/qa/check-architecture.mjs";

const ROOT = process.cwd();

describe("architecture import graph", () => {
  it("treats import type, export type and type-only named specifiers as type-only", () => {
    expect(importsOf('import type { A } from "./a";')[0].typeOnly).toBe(true);
    expect(importsOf('export type { A } from "./a";')[0].typeOnly).toBe(true);
    expect(importsOf('import { type A, type B } from "./a";')[0].typeOnly).toBe(true);
  });

  it("treats a mixed named import and a side-effect import as runtime", () => {
    expect(importsOf('import { type A, B } from "./a";')[0].typeOnly).toBe(false);
    expect(importsOf('import "./a";')[0].typeOnly).toBe(false);
    expect(importsOf('import value from "./a";')[0].typeOnly).toBe(false);
  });

  it("finds a runtime cycle and ignores the same edge when it is type-only", () => {
    const a = path.join(ROOT, "src/lib/a.ts");
    const b = path.join(ROOT, "src/lib/b.ts");
    const runtime = new Map([
      [a, [{ target: b, typeOnly: false }]],
      [b, [{ target: a, typeOnly: false }]],
    ]);
    expect(findRuntimeCycles(runtime)).toHaveLength(1);

    const typeOnly = new Map([
      [a, [{ target: b, typeOnly: false }]],
      [b, [{ target: a, typeOnly: true }]],
    ]);
    expect(findRuntimeCycles(typeOnly)).toEqual([]);
  });

  it("maps every main source layer to a domain", () => {
    for (const name of ["app", "components", "hooks", "i18n", "lib", "server", "types"]) {
      expect(domainOf(path.join(ROOT, "src", name, "x.ts"))).toBe(name);
    }
  });

  it("allows a type-only cross-layer edge and flags a runtime one", () => {
    const component = path.join(ROOT, "src/components/x.tsx");
    const server = path.join(ROOT, "src/server/x.ts");
    const typeOnly = new Map([[component, [{ target: server, typeOnly: true }]]]);
    expect(boundaryViolations([component], typeOnly)).toEqual([]);

    const runtime = new Map([[component, [{ target: server, typeOnly: false }]]]);
    const violations = boundaryViolations([component], runtime);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("components/x.tsx");
    expect(violations[0]).toContain("server/x.ts");
  });
});
