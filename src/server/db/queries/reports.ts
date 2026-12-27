import "server-only";

import { getNetWorthReport as getNetWorthReportRepo, type SqlClient } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import type { DriverMonth } from "@/lib/net-worth-drivers";

export interface NetWorthReport {
  history: { date: string; netWorth: number }[];
  drivers: DriverMonth[];
}

export async function netWorthReport(
  workspaceId: number,
  today: string,
  months = 12,
  client: SqlClient = requireV3Database(),
): Promise<NetWorthReport> {
  return getNetWorthReportRepo(client, String(workspaceId), today, months);
}
