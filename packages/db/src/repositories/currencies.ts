import { withWorkspace, type SqlClient } from "../client";

export interface CurrencyUsage {
  currency: string;
  transactions: number;
  assets: number;
}

/** Currencies that appear on real transactions or assets, most used first. */
export async function getCurrencyUsage(
  client: SqlClient,
  workspaceId: string,
): Promise<CurrencyUsage[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      currency: string;
      transactions: string;
      assets: string;
    }>(
      `SELECT currency, SUM(tx)::text AS transactions, SUM(asset)::text AS assets FROM (
         SELECT UPPER(original_currency) AS currency, 1 AS tx, 0 AS asset
           FROM transactions
          WHERE workspace_id = $1 AND original_currency IS NOT NULL AND original_currency <> ''
         UNION ALL
         SELECT UPPER(currency), 0, 1 FROM assets
          WHERE workspace_id = $1 AND currency IS NOT NULL AND currency <> ''
       ) GROUP BY currency ORDER BY SUM(tx) + SUM(asset) DESC`,
      [workspaceId],
    );
    return rows.map((row) => ({
      currency: row.currency,
      transactions: Number(row.transactions),
      assets: Number(row.assets),
    }));
  });
}

/** The global display base; ILS unless the owner chose another. */
export async function getBaseCurrency(client: SqlClient): Promise<string> {
  const row = await client.get<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'base_currency'",
  );
  return (row?.value ?? "ILS").toUpperCase();
}
