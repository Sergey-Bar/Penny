import { z } from "zod";
import { defineRoute } from "@/server/v3/http/define-route";
import {
  diffEngineRows,
  summarizeEngineDiff,
  type DryRunRowInput,
} from "@/server/sync/engine-diff";
import { validateEnginePreference } from "@/server/scrapers/engines";
import { ApiError } from "@/server/lib/api-error";

export const dynamic = "force-dynamic";

const rowSchema = z
  .object({
    identifier: z.string().nullable().optional(),
    transactionId: z.string().nullable().optional(),
    accountNumber: z.string().nullable().optional(),
    account: z.string().nullable().optional(),
    date: z.string().nullable().optional(),
    processedDate: z.string().nullable().optional(),
    chargedAmount: z.number().nullable().optional(),
    amount: z.number().nullable().optional(),
    originalAmount: z.number().nullable().optional(),
    description: z.string().nullable().optional(),
    memo: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

const bodySchema = z.object({
  provider: z.string().trim().min(1).max(60),
  engine: z.string().trim().min(1).max(80),
  primaryRows: z.array(rowSchema).max(20_000).default([]),
  candidateRows: z.array(rowSchema).max(20_000).default([]),
  toleranceDays: z.number().int().min(0).max(10).optional(),
  fallbackOrder: z.array(z.string().trim().max(80)).max(10).optional(),
});

/** Dry-run preview before an engine switch; never writes to the ledger. */
export const POST = defineRoute({
  route: "v3/finance360/connections/[id]/preview",
  method: "POST",
  roles: ["admin", "editor", "viewer"],
  body: bodySchema,
  idempotent: false,
  handler: async ({ body }) => {
    const problems = validateEnginePreference({
      provider: body.provider,
      chosenEngine: body.engine,
      fallbackOrder: body.fallbackOrder,
    });
    if (problems.length > 0) {
      throw new ApiError(
        problems.map((p) => `${p.field}: ${p.problem}`).join("; "),
        400,
        "validation_failed",
      );
    }
    const diff = diffEngineRows(
      body.primaryRows as DryRunRowInput[],
      body.candidateRows as DryRunRowInput[],
      {
        toleranceDays: body.toleranceDays,
      },
    );
    return {
      provider: body.provider,
      engine: body.engine,
      summary: summarizeEngineDiff(diff),
      window: diff.window,
      matchRate: diff.matchRate,
      identifierMatches: diff.identifierMatches,
      facetMatches: diff.facetMatches,
      newRowCount: diff.newRows.length,
      changedRowCount: diff.changedRows.length,
      likelyDuplicates: diff.likelyDuplicates.length,
      changedRows: diff.changedRows.slice(0, 100).map((row) => ({
        identifier: row.candidate.identifier,
        primary: row.primary,
        candidate: row.candidate,
        differences: row.differences,
        dayDelta: row.dayDelta,
      })),
      clean: diff.clean,
    };
  },
});
