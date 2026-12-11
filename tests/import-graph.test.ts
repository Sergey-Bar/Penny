import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildFullGraph,
  buildGraph,
  classifySpecifiers,
  findCycles,
  layerViolations,
} from "../scripts/qa/lib/import-graph.mjs";

const ROOT = process.cwd();

function withSource(source: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-graph-"));
  const file = path.join(dir, "sample.ts");
  fs.writeFileSync(file, source);
  return file;
}

describe("import graph: explicit exclusions", () => {
  it("drops type-only imports, type re-exports and inline import types", () => {
    const file = withSource(`
      import type { A } from "./a";
      import { type B } from "./b";
      export type { C } from "./c";
      export { type D } from "./d";
      type E = import("./e").E;
      export type F = import("./f").F;
    `);
    expect(classifySpecifiers(file)).toEqual({ static: [], deferred: [] });
  });

  it("keeps runtime imports, namespaces, star re-exports and mixed type/value imports", () => {
    const file = withSource(`
      import "./side-effect";
      import def from "./default";
      import * as ns from "./namespace";
      import { type T, value } from "./mixed";
      export * from "./star";
      export { value as re } from "./re-export";
    `);
    const { static: direct } = classifySpecifiers(file);
    expect(direct).toEqual([
      "./side-effect",
      "./default",
      "./namespace",
      "./mixed",
      "./star",
      "./re-export",
    ]);
  });

  it("records dynamic import() as deferred, not static", () => {
    const file = withSource(`
      export async function load() {
        return import("./lazy");
      }
    `);
    expect(classifySpecifiers(file)).toEqual({ static: [], deferred: ["./lazy"] });
  });
});

describe("import graph: cycle detection", () => {
  it("finds a two-node cycle and reports it once", () => {
    const a = path.join(ROOT, "src", "a.ts");
    const b = path.join(ROOT, "src", "b.ts");
    const graph = new Map([
      [a, [b]],
      [b, [a]],
    ]);
    const cycles = findCycles(graph);
    expect(cycles).toHaveLength(1);
    expect(new Set(cycles[0])).toEqual(new Set([a, b]));
  });

  it("returns nothing for an acyclic graph", () => {
    const a = path.join(ROOT, "src", "a.ts");
    const b = path.join(ROOT, "src", "b.ts");
    expect(
      findCycles(
        new Map([
          [a, [b]],
          [b, []],
        ]),
      ),
    ).toEqual([]);
  });
});

describe("import graph: layer rules", () => {
  it("flags a lib module that imports server code", () => {
    const from = path.join(ROOT, "src", "lib", "x.ts");
    const to = path.join(ROOT, "src", "server", "y.ts");
    const violations = layerViolations(ROOT, new Map([[from, [to]]]));
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({
      rule: "lib-purity",
      from: "src/lib/x.ts",
      to: "src/server/y.ts",
    });
  });

  it("allows the api client exception and lib-to-lib edges", () => {
    const api = path.join(ROOT, "src", "lib", "api.ts");
    const server = path.join(ROOT, "src", "server", "y.ts");
    const peer = path.join(ROOT, "src", "lib", "z.ts");
    const other = path.join(ROOT, "src", "lib", "w.ts");
    expect(
      layerViolations(
        ROOT,
        new Map([
          [api, [server]],
          [peer, [other]],
        ]),
      ),
    ).toHaveLength(0);
  });
});

describe("repository architecture", () => {
  it("has no runtime import cycle in src", () => {
    expect(findCycles(buildGraph(ROOT))).toEqual([]);
  });

  it("respects the layer boundaries in docs/architecture.md", () => {
    expect(layerViolations(ROOT, buildFullGraph(ROOT))).toEqual([]);
  });
});
