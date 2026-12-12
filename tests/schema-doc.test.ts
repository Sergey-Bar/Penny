import { describe, it, expect } from "vitest";
import { renderSchemaReference } from "../scripts/qa/lib/schema-doc.mjs";

const schema = [
  {
    name: "workspaces",
    columns: [
      { name: "id", type: "INTEGER", notnull: 1, dflt_value: null, pk: 1 },
      { name: "name", type: "TEXT", notnull: 0, dflt_value: "'home'", pk: 0 },
    ],
    foreignKeys: [],
  },
  {
    name: "transactions",
    columns: [{ name: "workspace_id", type: "INTEGER", notnull: 1, dflt_value: null, pk: 0 }],
    foreignKeys: [
      {
        from: "workspace_id",
        table: "workspaces",
        to: "id",
        on_delete: "CASCADE",
        on_update: "NO ACTION",
      },
    ],
  },
];

describe("schema reference renderer", () => {
  it("lists tables and renders columns with nullability and primary keys", () => {
    const text = renderSchemaReference(schema);
    expect(text).toContain("2 table(s).");
    expect(text).toContain("| `workspaces` | 2 | 0 |");
    expect(text).toContain("| `id` | INTEGER | no | - | yes |");
    expect(text).toContain("| `name` | TEXT | yes | `'home'` | - |");
  });

  it("renders foreign keys with their delete and update actions", () => {
    const text = renderSchemaReference(schema);
    expect(text).toContain(
      "`workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)",
    );
  });

  it("handles an empty schema", () => {
    expect(renderSchemaReference([])).toContain("0 table(s).");
  });
});
