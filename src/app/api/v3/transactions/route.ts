import { z } from "zod";
import { isISODate } from "@penny/core/dates";
import { listTransactions, type TransactionFilter } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const countParam = z
  .string()
  .regex(/^(?:0|[1-9]\d*)$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value), "invalid number")
  .optional();
const idParam = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value), "invalid id")
  .optional();

const querySchema = z.object({
  from: z.string().refine(isISODate, "expected YYYY-MM-DD").optional(),
  to: z.string().refine(isISODate, "expected YYYY-MM-DD").optional(),
  search: z.string().max(200).optional(),
  category: idParam,
  categoryId: idParam,
  kind: z.enum(["expense", "income", "transfer"]).optional(),
  owner: z.string().max(100).optional(),
  account: z.string().max(100).optional(),
  hidden: z.string().optional(),
  limit: countParam,
  offset: countParam,
  cursor: z
    .string()
    .max(512)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
});

export const GET = defineRoute({
  route: "v3/transactions",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    const filter: TransactionFilter = {
      from: query.from,
      to: query.to,
      search: query.search,
      categoryId: query.category ?? query.categoryId,
      kind: query.kind,
      owner: query.owner,
      account: query.account,
      hidden: query.hidden === "1",
      limit: query.limit,
      offset: query.offset,
      cursor: query.cursor,
    };
    return listTransactions(client, workspace.workspaceId, filter);
  },
});
