"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchPendingOtps } from "@/components/layout/global-otp-dialog";
import { Switch } from "@/components/ui/switch";
import { IconButton } from "@/components/ui/icon-button";
import { Label } from "@/components/ui/label";
import { RotateCw, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BankProviderInfo } from "@/lib/types";
import { translateProviderName } from "@/lib/i18n-data";

interface TwoFactorSectionProps {
  info: BankProviderInfo;
  requiresManualTwoFactor: boolean;
  hasTwoFactorToken?: boolean;
  rememberDevice?: boolean;
  scheduled?: boolean;
  onSchedule?: (enabled: boolean) => void;
  onRememberDevice?: (enabled: boolean) => void;
  onChangeManualFlag: (next: boolean) => void;
  onResetToken?: () => void;
  resetPending?: boolean;
  /**
   * When true, render the "Reset 2FA" button. Only meaningful for
   * programmatic-2FA banks (OneZero today).
   */
  showResetButton?: boolean;
}

export function TwoFactorSection({
  info,
  requiresManualTwoFactor,
  hasTwoFactorToken = false,
  rememberDevice,
  scheduled,
  onSchedule,
  onRememberDevice,
  onChangeManualFlag,
  onResetToken,
  resetPending = false,
  showResetButton = false,
}: TwoFactorSectionProps) {
  const t = useTranslations("setup");
  const tBanks = useTranslations("banks");
  const bank = translateProviderName(info.id, info.name, tBanks);
  const { data } = useQuery({
    queryKey: ["sync-otp-pending"],
    queryFn: fetchPendingOtps,
    enabled: info.id === "hapoalim",
  });
  const supportsProgrammatic = Boolean(info.supportsProgrammaticTwoFactor);

  return (
    <div className="space-y-3 rounded-2xl bg-muted/30 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" />
        {t("twoFaTitle")}
      </div>

      {supportsProgrammatic ? (
        <p className="text-xs text-muted-foreground">
          {t("twoFaProgrammaticHint", { bank })}
          {hasTwoFactorToken && ` ${t("twoFaProgrammaticHintHasToken")}`}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {info.id === "hapoalim" && data?.hapoalimEnabled
            ? t("hapoalimSmsHint")
            : t("twoFaManualHint", { bank })}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`${info.id}-manual-2fa`} className="text-sm font-medium">
          {t("twoFaAccountRequires")}
        </Label>
        <Switch
          id={`${info.id}-manual-2fa`}
          checked={requiresManualTwoFactor}
          onCheckedChange={onChangeManualFlag}
          disabled={supportsProgrammatic}
        />
      </div>
      {supportsProgrammatic ? (
        <p className="text-xs text-muted-foreground">{t("twoFaProgrammaticNote", { bank })}</p>
      ) : null}

      {info.id === "hapoalim" &&
      data?.hapoalimEnabled &&
      requiresManualTwoFactor &&
      rememberDevice !== undefined &&
      onRememberDevice ? (
        <div className="space-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="hapoalim-remember" className="text-sm font-medium">
              {t("hapoalimRemember")}
            </Label>
            <Switch
              id="hapoalim-remember"
              checked={rememberDevice}
              onCheckedChange={onRememberDevice}
              disabled={resetPending}
              aria-describedby="hapoalim-remember-help"
            />
          </div>
          <p id="hapoalim-remember-help" className="text-xs text-muted-foreground">
            {t("hapoalimRememberHint")}
          </p>
          {rememberDevice && onSchedule && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="hapoalim-schedule">{t("hapoalimSchedule")}</Label>
              <Switch
                id="hapoalim-schedule"
                checked={scheduled ?? false}
                onCheckedChange={onSchedule}
                disabled={resetPending}
              />
            </div>
          )}
          {rememberDevice && (
            <p role="status" className="text-xs font-medium">
              {t(hasTwoFactorToken ? "hapoalimRemembered" : "hapoalimRememberPending")}
            </p>
          )}
        </div>
      ) : null}
      {showResetButton && supportsProgrammatic && hasTwoFactorToken ? (
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div>
            <div className="text-sm font-medium">{t("twoFaSavedTokenTitle")}</div>
            <div className="text-xs text-muted-foreground">{t("twoFaSavedTokenHint")}</div>
          </div>
          <IconButton
            label={resetPending ? t("twoFaResetting") : t("twoFaResetButton")}
            variant="outline"
            onClick={onResetToken}
            disabled={resetPending}
          >
            <RotateCw className="size-4" aria-hidden />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
