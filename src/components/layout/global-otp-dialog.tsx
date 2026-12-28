"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { INVESTMENT_HOUSES } from "@/lib/investment-houses";
import { otpTabHeaders } from "@/lib/api/otp-tab";
import { fetchJSON } from "@/lib/api";
import type { ActivitySnapshot } from "@/lib/types";

interface PendingOtpItem {
  syncRunId: number;
  provider: string;
  label?: string;
}

const HOUSE_MAP = new Map<string, { he: string; en: string }>(
  INVESTMENT_HOUSES.map((h) => [h.id, h.name]),
);

interface PendingOtps {
  pending: PendingOtpItem[];
  hapoalimEnabled?: boolean;
  hapoalim?: { id: string; step: number };
}

export async function fetchPendingOtps(): Promise<PendingOtps> {
  try {
    return await fetchJSON<PendingOtps>("/api/sync/otp", {
      headers: otpTabHeaders(),
      cache: "no-store",
    });
  } catch {
    return { pending: [] };
  }
}

/**
 * Global SMS / OTP prompt shown on any route when a background or main-button sync
 * (bank or investment house) pauses for a one-time verification code.
 */
export function GlobalOtpDialog({ hapoalimOnly = false }: { hapoalimOnly?: boolean } = {}) {
  const locale = useLocale();
  const t = useTranslations("otpDialog");
  const he = locale === "he";
  const queryClient = useQueryClient();

  const activity = queryClient.getQueryData<ActivitySnapshot>(["activity"]);
  const syncActive = activity?.sync.active === true;

  const { data } = useQuery({
    queryKey: ["sync-otp-pending"],
    queryFn: fetchPendingOtps,
    refetchInterval: (q) => {
      const hasPending = (q.state.data?.pending.length ?? 0) > 0;
      return hasPending || syncActive || q.state.data?.hapoalimEnabled ? 2000 : 8000;
    },
    refetchIntervalInBackground: false,
  });

  const pending = data?.pending ?? [];
  const hasSyncDialogOpen =
    typeof document !== "undefined" &&
    Boolean(document.querySelector("[data-sync-progress-dialog]"));

  // SyncProgressDialog handles positive bank syncRunIds inline when it is open;
  // pension OTPs (negative syncRunId) or any OTP when on another screen use this global dialog.
  const activeOtp = pending.find((p) => p.syncRunId < 0 || !hasSyncDialogOpen) ?? null;

  if (data?.hapoalim) {
    const { id, step } = data.hapoalim;
    return (
      <OtpForm
        key={id}
        challengeId={id}
        providerTitle={t(step === 1 ? "hapoalim" : "hapoalimNext")}
      />
    );
  }
  if (!activeOtp || hapoalimOnly) return null;

  const house = HOUSE_MAP.get(activeOtp.provider);
  const providerTitle =
    activeOtp.label && activeOtp.label !== activeOtp.provider
      ? `${house ? (he ? house.he : house.en) : activeOtp.provider} · ${activeOtp.label}`
      : house
        ? he
          ? house.he
          : house.en
        : activeOtp.provider;

  return (
    <OtpForm
      key={activeOtp.syncRunId}
      syncRunId={activeOtp.syncRunId}
      providerTitle={providerTitle}
    />
  );
}

function OtpForm({
  syncRunId,
  challengeId,
  providerTitle,
}: {
  syncRunId?: number;
  challengeId?: string;
  providerTitle: string;
}) {
  const t = useTranslations("otpDialog");
  const common = useTranslations("common");
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const valid = challengeId ? /^[0-9]{4,8}$/.test(code.trim()) : Boolean(code.trim());
  const submit = async (cancel = false) => {
    if (submitting || (!cancel && !valid)) return;
    setSubmitting(true);
    try {
      await fetchJSON("/api/sync/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(challengeId ? otpTabHeaders() : {}) },
        body: JSON.stringify(
          challengeId
            ? { challengeId, ...(cancel ? { cancel: true } : { code: code.trim() }) }
            : { syncRunId, code: code.trim() },
        ),
      });
    } catch (err) {
      toast.error(
        !challengeId && err instanceof Error && err.message ? err.message : t("submitFailed"),
      );
    } finally {
      setCode("");
      await queryClient.invalidateQueries({ queryKey: ["sync-otp-pending"] });
      setSubmitting(false);
    }
  };

  return (
    <Dialog open>
      <DialogContent className="max-w-sm" showCloseButton={false}>
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
            <KeyRound className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-base">{t("required")}</DialogTitle>
            <DialogDescription className="break-words text-xs">{providerTitle}</DialogDescription>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="mt-3 space-y-3"
        >
          <Input
            autoFocus
            aria-label={t("placeholder")}
            dir="ltr"
            inputMode="numeric"
            type={challengeId ? "password" : "text"}
            autoComplete="one-time-code"
            maxLength={challengeId ? 8 : undefined}
            placeholder={t("placeholder")}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={submitting}
          />
          <div className="flex justify-end gap-2">
            {challengeId && (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => void submit(true)}
              >
                {common("cancel")}
              </Button>
            )}
            <Button type="submit" disabled={!valid || submitting}>
              {submitting ? t("sending") : t("submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
