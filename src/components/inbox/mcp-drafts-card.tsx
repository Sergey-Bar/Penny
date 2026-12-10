"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { decideMcpDraft, getMcpDrafts } from "@/lib/api";

/**
 * Assistant drafts waiting for a person. Only visible when MCP writes are on and a draft exists;
 * the same approve/reject contract as a document proposal, and nothing is applied before approval.
 */
export function McpDraftsCard() {
  const t = useTranslations("inbox.mcp");
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["mcp-drafts"],
    queryFn: getMcpDrafts,
    refetchInterval: 30000,
  });
  const decideMutation = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "approve" | "reject" }) =>
      decideMcpDraft(id, action),
    onSuccess: async (_data, variables) => {
      await qc.invalidateQueries({ queryKey: ["mcp-drafts"] });
      toast.success(variables.action === "approve" ? t("approved") : t("rejected"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const drafts = query.data?.drafts ?? [];
  if (!query.data?.enabled || drafts.length === 0) return null;

  return (
    <section aria-labelledby="mcp-drafts" className="mb-4">
      <h2 id="mcp-drafts" className="mb-2 px-1 text-sm font-semibold">
        {t("title")}
      </h2>
      <p className="mb-2 px-1 text-caption text-muted-foreground">{t("hint")}</p>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
        {drafts.map((draft) => (
          <li key={draft.id} className="flex items-start justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t(`tool_${draft.tool}`)}</p>
              <p className="truncate text-caption text-muted-foreground">
                {JSON.stringify(draft.args).slice(0, 160)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                onClick={() => decideMutation.mutate({ id: draft.id, action: "approve" })}
                disabled={decideMutation.isPending}
              >
                <Check aria-hidden /> {t("approve")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => decideMutation.mutate({ id: draft.id, action: "reject" })}
                disabled={decideMutation.isPending}
              >
                <X aria-hidden /> {t("reject")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
