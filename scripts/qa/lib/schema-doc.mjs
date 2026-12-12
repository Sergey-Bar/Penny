/**
 * Render the live schema as the committed reference. Pure so the gate and its test share one rule.
 */
export function renderSchemaReference(schema) {
  const lines = [
    "# Schema reference",
    "",
    "Generated from `src/server/db/migrations/*.sql` by `npm run docs:schema`. Do not edit by hand;",
    "run the command after a migration. The migrations win on any difference.",
    "",
    `${schema.length} table(s).`,
    "",
    "## Index",
    "",
    "| Table | Columns | Foreign keys |",
    "| --- | --- | --- |",
  ];
  for (const table of schema) {
    lines.push(`| \`${table.name}\` | ${table.columns.length} | ${table.foreignKeys.length} |`);
  }
  lines.push("");
  for (const table of schema) {
    lines.push(`## ${table.name}`, "");
    lines.push("| Column | Type | Null | Default | PK |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const column of table.columns) {
      lines.push(
        `| \`${column.name}\` | ${column.type || "-"} | ${column.notnull ? "no" : "yes"} | ${
          column.dflt_value === null
            ? "-"
            : `\`${String(column.dflt_value).replace(/\\/g, "\\\\").replace(/\|/g, "\\|")}\``
        } | ${column.pk ? "yes" : "-"} |`,
      );
    }
    if (table.foreignKeys.length > 0) {
      lines.push("", "Foreign keys:", "");
      for (const key of table.foreignKeys)
        lines.push(
          `- \`${key.from}\` → \`${key.table}.${key.to ?? "rowid"}\` (on delete ${key.on_delete}, on update ${key.on_update})`,
        );
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
