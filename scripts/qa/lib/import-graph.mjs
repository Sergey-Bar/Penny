/**
 * Shared import-graph analysis for architecture gates and the code-health report.
 *
 * The graph is built from the TypeScript AST, not from a regex, so the exclusions are explicit:
 *   - `import type` and `export type` edges are type-only and are not runtime dependencies.
 *   - inline `import("...").Type` annotations are type-only and are not runtime dependencies.
 *   - `export { type A } from "..."` is type-only when every named export is type-only.
 *   - an import of a file by itself is never a meaningful dependency and is dropped.
 *
 * Runtime dynamic `import("...")` calls are deferred edges: they load after module evaluation, so
 * the cycle graph excludes them, while the layer check still includes them.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx"];

const SKIP_DIRS = new Set(["node_modules", ".next", ".next-demo", "coverage", "dist-desktop"]);

export function walkSource(root, dirs = ["src"]) {
  const files = [];
  const visit = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) visit(full);
      } else if (EXTENSIONS.includes(path.extname(entry.name))) {
        files.push(full);
      }
    }
  };
  for (const dir of dirs) visit(path.join(root, dir));
  return files.sort();
}

export function resolveImport(root, from, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(root, "src", specifier.slice(2));
  else if (specifier.startsWith("@penny/")) {
    const [, name, ...rest] = specifier.split("/");
    base = path.join(root, "packages", name, "src", ...rest);
  } else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  const candidates = [base, ...EXTENSIONS.map((ext) => base + ext)];
  for (const ext of EXTENSIONS) candidates.push(path.join(base, `index${ext}`));
  for (const ext of EXTENSIONS) candidates.push(path.join(base, `src`, `index${ext}`));
  return (
    candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ??
    null
  );
}

function scriptKindFor(file) {
  const ext = path.extname(file);
  if (ext === ".tsx") return ts.ScriptKind.TSX;
  if (ext === ".jsx") return ts.ScriptKind.JSX;
  if (ext === ".js") return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function isTypeOnlyImport(node) {
  const clause = node.importClause;
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  if (!bindings) return false;
  if (ts.isNamespaceImport(bindings)) return false;
  return bindings.elements.every((element) => element.isTypeOnly);
}

function isTypeOnlyExport(node) {
  if (node.isTypeOnly) return true;
  const clause = node.exportClause;
  if (!clause || !ts.isNamedExports(clause)) return false;
  return clause.elements.every((element) => element.isTypeOnly);
}

/**
 * Runtime specifiers imported by one file, split by loading semantics.
 *
 * `static` edges run at module evaluation and can create an initialization cycle. `deferred` edges
 * are `import("...")` calls inside a function; they load later and are excluded from the cycle graph
 * by explicit rule (they still count for layer direction, because a lib module may not defer-load a
 * server module).
 */
export function classifySpecifiers(file) {
  const source = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKindFor(file));
  const result = { static: [], deferred: [] };

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!isTypeOnlyImport(node)) result.static.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      if (!isTypeOnlyExport(node)) result.static.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [argument] = node.arguments;
      if (argument && ts.isStringLiteral(argument)) result.deferred.push(argument.text);
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return result;
}

/** Every runtime specifier, static first then deferred, de-duplicated. */
export function runtimeSpecifiers(file) {
  const { static: direct, deferred } = classifySpecifiers(file);
  return [...new Set([...direct, ...deferred])];
}

function buildFrom(root, dirs, includeDeferred) {
  const files = walkSource(root, dirs);
  const graph = new Map();
  for (const file of files) {
    const { static: direct, deferred } = classifySpecifiers(file);
    const specifiers = includeDeferred ? [...direct, ...deferred] : direct;
    const deps = new Set();
    for (const specifier of specifiers) {
      const resolved = resolveImport(root, file, specifier);
      if (resolved && resolved !== file) deps.add(resolved);
    }
    graph.set(file, [...deps].sort());
  }
  return graph;
}

/**
 * Runtime import graph for cycle detection. Deferred dynamic imports are excluded by explicit rule:
 * they do not create a module-initialization cycle.
 */
export function buildGraph(root, dirs = ["src", "packages"]) {
  return buildFrom(root, dirs, false);
}

/** Full runtime graph, including deferred dynamic imports, for layer-direction checks. */
export function buildFullGraph(root, dirs = ["src", "packages"]) {
  return buildFrom(root, dirs, true);
}

/** Every runtime cycle, as a path from the first repeated file. Self edges are already dropped. */
export function findCycles(graph) {
  const state = new Map();
  const stack = [];
  const cycles = new Map();

  const visit = (file) => {
    const current = state.get(file) ?? 0;
    if (current === 1) {
      const start = stack.indexOf(file);
      const cycle = [...stack.slice(start), file];
      const key = [...cycle].sort().join(" -> ");
      if (!cycles.has(key)) cycles.set(key, cycle);
      return;
    }
    if (current === 2) return;
    state.set(file, 1);
    stack.push(file);
    for (const dep of graph.get(file) ?? []) visit(dep);
    stack.pop();
    state.set(file, 2);
  };

  for (const file of graph.keys()) visit(file);
  return [...cycles.values()];
}

/**
 * Layer rules from docs/architecture.md. Each rule is a source glob and the layers it must not
 * import. Only runtime edges are checked; type-only edges are already excluded from the graph.
 */
export const LAYER_RULES = [
  {
    name: "lib-purity",
    from: /^src\/lib\//,
    forbidden: [
      /^src\/server\//,
      /^src\/components\//,
      /^src\/app\//,
      /^packages\/db\//,
      /^packages\/design\//,
    ],
    except: [/^src\/lib\/api\.ts$/],
    reason: "src/lib is pure and may not import server, components, app, db or design code",
  },
  {
    name: "server-isolation",
    from: /^src\/server\//,
    forbidden: [/^src\/components\//, /^src\/app\//],
    except: [],
    reason: "src/server may not import UI or route code",
  },
  {
    name: "ui-isolation",
    from: /^src\/components\//,
    forbidden: [/^src\/server\//, /^packages\/db\//],
    except: [],
    reason: "src/components may not import server or db code",
  },
  {
    name: "hooks-isolation",
    from: /^src\/hooks\//,
    forbidden: [/^src\/server\//, /^packages\/db\//],
    except: [],
    reason: "src/hooks may not import server or db code",
  },
  {
    name: "contracts-core-purity",
    from: /^packages\/(contracts|core)\//,
    forbidden: [/^packages\/db\//, /^packages\/design\//, /^src\//],
    except: [],
    reason: "contracts and core are pure and may not import db, design, server or app code",
  },
  {
    name: "db-isolation",
    from: /^packages\/db\//,
    forbidden: [/^src\/components\//, /^src\/app\//, /^packages\/design\//],
    except: [],
    reason: "packages/db is server-only and may not import UI, route or design code",
  },
  {
    name: "design-isolation",
    from: /^packages\/design\//,
    forbidden: [/^packages\/db\//, /^src\/server\//, /^src\/app\//],
    except: [],
    reason: "packages/design may not import db, server or route code",
  },
];

function relative(root, file) {
  return path.relative(root, file).replace(/\\/g, "/");
}

/** Layer violations from the runtime graph, with directory and line-free file evidence. */
export function layerViolations(root, graph) {
  const violations = [];
  for (const [file, deps] of graph) {
    const source = relative(root, file);
    for (const rule of LAYER_RULES) {
      if (!rule.from.test(source)) continue;
      if (rule.except.some((pattern) => pattern.test(source))) continue;
      for (const dep of deps) {
        const target = relative(root, dep);
        if (!rule.forbidden.some((pattern) => pattern.test(target))) continue;
        violations.push({ rule: rule.name, reason: rule.reason, from: source, to: target });
      }
    }
  }
  return violations;
}

export function describeCycle(root, cycle) {
  return cycle.map((file) => relative(root, file)).join(" -> ");
}
