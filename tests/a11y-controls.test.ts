import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src", "components");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

const attr = (node: ts.JsxAttributes, name: string) => {
  const found = node.properties.find(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) && property.name.getText() === name,
  );
  return found;
};

const attrValue = (node: ts.JsxAttributes, name: string): string | null => {
  const found = attr(node, name);
  if (!found) return null;
  if (!found.initializer) return "";
  if (ts.isStringLiteral(found.initializer)) return found.initializer.text;
  return found.initializer.getText();
};

const tagName = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement) => node.tagName.getText();

const hasText = (node: ts.JsxElement | ts.JsxFragment): boolean =>
  node.children.some((child) => {
    if (ts.isJsxText(child)) return child.text.trim().length > 0;
    if (ts.isJsxExpression(child)) return child.expression != null;
    if (ts.isJsxElement(child) || ts.isJsxFragment(child)) return hasText(child);
    return false;
  });

function insideLabel(node: ts.Node): boolean {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isJsxElement(parent) && tagName(parent.openingElement) === "label") return true;
    if (ts.isCallExpression(parent) && parent.expression.getText() === "label") return true;
  }
  return false;
}

export function controlViolations(file: string, source: string): string[] {
  const path = relative(process.cwd(), file).split(sep).join("/");
  // Vendored shadcn primitives forward attributes from their callers.
  if (path.startsWith("src/components/ui/")) return [];
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const labelFor = new Set<string>();
  const out: string[] = [];

  const visitLabels = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const value = attrValue(opening.attributes, "htmlFor");
      if (value) labelFor.add(value);
    }
    ts.forEachChild(node, visitLabels);
  };
  visitLabels(sourceFile);

  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = tagName(opening);
      const line = sourceFile.getLineAndCharacterOfPosition(opening.getStart()).line + 1;
      const where = `${path}:${line} <${tag}>`;
      const name =
        attrValue(opening.attributes, "aria-label") ??
        attrValue(opening.attributes, "aria-labelledby") ??
        attrValue(opening.attributes, "title");
      const text = ts.isJsxElement(node) ? hasText(node) : false;

      if (tag === "IconButton") {
        const label = attrValue(opening.attributes, "label");
        if (!label && !name) out.push(`${where} needs a label`);
      } else if (
        tag === "button" ||
        (tag === "Button" && attrValue(opening.attributes, "size") === "icon")
      ) {
        if (!text && !name) out.push(`${where} needs an accessible name`);
      }

      if (
        (attrValue(opening.attributes, "role") === "status" ||
          attr(opening.attributes, "aria-live") != null) &&
        !text &&
        !name
      ) {
        out.push(`${where} needs visible status text`);
      }

      if (tag === "Input" || tag === "input" || tag === "select" || tag === "textarea") {
        const type = attrValue(opening.attributes, "type");
        const id = attrValue(opening.attributes, "id");
        const hidden =
          type === "hidden" ||
          attr(opening.attributes, "aria-hidden") != null ||
          attrValue(opening.attributes, "tabIndex") === "-1";
        const labelled = !!name || insideLabel(node) || (!!id && labelFor.has(id));
        if (!hidden && !labelled) out.push(`${where} needs a label`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return out;
}

describe("accessible controls", () => {
  it("names every icon button and labels every input", () => {
    const violations = tsxFiles(ROOT).flatMap((file) =>
      controlViolations(file, readFileSync(file, "utf8")),
    );
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("would catch an unnamed icon button and input", () => {
    const example = join(ROOT, "example.tsx");
    expect(
      controlViolations(
        example,
        `export const A = () => (<div><IconButton><X /></IconButton><Input value="x" /></div>);`,
      ),
    ).toEqual([
      "src/components/example.tsx:1 <IconButton> needs a label",
      "src/components/example.tsx:1 <Input> needs a label",
    ]);
  });
});
