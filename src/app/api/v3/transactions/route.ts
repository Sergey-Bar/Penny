import { z } from "zod";
import { isISODate } from "@penny/core/dates";
import { listTransactionCards, listTransactions, type TransactionFilter } from "@penny/db";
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
  cardId: idParam,
  includeCards: z.literal("1").optional(),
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
    const includeCards = query.includeCards === "1";
    const listed =
      includeCards || query.cardId !== undefined
        ? await listTransactionCards(client, workspace.workspaceId)
        : undefined;
    const cardOptions = listed
      ? {
          cards: listed.cards,
          canEditCards:
            listed.canEditCards && (workspace.role === "admin" || workspace.role === "editor"),
        }
      : undefined;
    const cards = listed
      ? new Map(listed.cards.map((card) => [card.id, card] as const))
      : undefined;
    if (query.cardId !== undefined && !cards?.has(query.cardId)) {
      return {
        transactions: [],
        total: 0,
        nextCursor: null,
        hasMore: false,
        ...(cardOptions ?? {}),
      };
    }
    const filter: TransactionFilter = {
      from: query.from,
      to: query.to,
      search: query.search,
      categoryId: query.category ?? query.categoryId,
      cardId: query.cardId,
      cards,
      includeCards,
      kind: query.kind,
      owner: query.owner,
      account: query.account,
      hidden: query.hidden === "1",
      limit: query.limit,
      offset: query.offset,
      cursor: query.cursor,
    };
    const result = await listTransactions(client, workspace.workspaceId, filter);
    return cardOptions ? { ...result, ...cardOptions } : result;
  },
});
