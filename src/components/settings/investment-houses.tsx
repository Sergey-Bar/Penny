"use client";

import { intlLocale } from "@/i18n/locales";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Ellipsis, ExternalLink, Pencil, Plus, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SourceRow } from "@/components/settings/source-row";
import { Input } from "@/components/ui/input";
import { InfoTip } from "@/components/ui/info-tip";
import { InstitutionGrid, InstitutionTile } from "@/components/settings/institution-grid";
import { INVESTMENT_HOUSES } from "@/lib/investment-houses";
import {
  INTERACTIVE,
  isPensionFund,
  LOGIN_FIELDS,
  type LoginField,
  type PensionFund,
} from "@/lib/pension";
import { parseSyncError } from "@/lib/sync-errors";
import {
  deletePension,
  getPensionCredentials,
  listPension,
  pensionAction,
  type PensionConnection,
} from "@/lib/api";
import { PensionReportImport } from "./pension-report-import";

function formatSyncTime(ts: string, locale: string): string {
  const iso = ts.includes("T") ? ts : `${ts.replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

const FIELD_INPUTS = {
  id: { label: "pensionId", props: { inputMode: "numeric", autoComplete: "off" } },
  phone: { label: "pensionPhone", props: { inputMode: "tel", autoComplete: "tel" } },
  username: { label: "pensionUsername", props: { autoComplete: "username" } },
  password: {
    label: "pensionPassword",
    props: { type: "password", autoComplete: "current-password" },
  },
} as const satisfies Record<LoginField, { label: string; props: object }>;

/** Progress steps the custom scrapers report; the library's own progress text is not shown. */
const STEPS: Partial<
  Record<
    string,
    "pensionStepLogin" | "pensionStepOtp" | "pensionStepBalances" | "pensionStepExport"
  >
> = {
  login: "pensionStepLogin",
  otp: "pensionStepOtp",
  balances: "pensionStepBalances",
  export: "pensionStepExport",
};

/** Investment houses: the wired funds connect and sync balances into assets; the rest are listed as coming soon. */
export function InvestmentHouses({ mode = "all" }: { mode?: "all" | "connected" | "catalog" }) {
  const t = useTranslations("settings.bank");
  const tc = useTranslations("settings.connections");
  const th = useTranslations("investmentHouses");
  const tError = useTranslations("syncErrors");
  // Known sync errors are stored in English; show them in the user's language.
  const errorText = (message: string) => {
    const { key, detail } = parseSyncError(message);
    return key ? [tError(key), detail].filter(Boolean).join(" ") : message;
  };
  const locale = useLocale();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["pension"],
    queryFn: listPension,
    // Poll only while a sync runs or waits for the SMS code.
    refetchInterval: (q) =>
      q.state.data?.connections.some((c) => c.state === "running" || c.state === "otp")
        ? 2000
        : false,
  });
  const [form, setForm] = useState<
    | ({
        connectionId?: number;
        fundId: PensionFund;
        label: string;
        isChild?: boolean;
      } & Record<LoginField, string>)
    | null
  >(null);
  const [codes, setCodes] = useState<Record<number, string>>({});
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<number | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["pension"] });
    void qc.invalidateQueries({ queryKey: ["assets"] });
  };
  const act = useMutation({
    mutationFn: pensionAction,
    onSuccess: () => {
      setForm(null);
      refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("pensionFailed")),
  });
  const connections = list.data?.connections ?? [];
  const editingHouse = form ? INVESTMENT_HOUSES.find((h) => h.id === form.fundId) : null;

  const openEdit = async (c: PensionConnection) => {
    if (!isPensionFund(c.fundId)) return;
    try {
      const res = await getPensionCredentials(c.id);
      const creds = res.connection.credentials;
      setForm({
        connectionId: c.id,
        fundId: c.fundId,
        label: res.connection.label ?? "",
        id: creds.id ?? "",
        phone: creds.phone ?? "",
        username: creds.username ?? "",
        password: creds.password ?? "",
      });
    } catch {
      setForm({
        connectionId: c.id,
        fundId: c.fundId,
        label: c.label ?? "",
        id: "",
        phone: "",
        username: "",
        password: "",
      });
      toast.error(t("pensionFailed"));
    }
  };

  const runningLine = (step: (typeof STEPS)[string]) =>
    step ? `${t("pensionRunning")} (${t(step)})` : t("pensionRunning");
  const statusLine = (c: PensionConnection) =>
    c.state === "running"
      ? runningLine(STEPS[c.message ?? ""])
      : c.state === "error" || (c.state === "idle" && c.lastError)
        ? t("pensionError", { message: errorText(c.message ?? c.lastError ?? "") })
        : c.lastSyncAt
          ? t("lastSync", { time: formatSyncTime(c.lastSyncAt, locale) })
          : t("statusNeverSynced");

  const showConnected = mode === "all" || mode === "connected";
  const showCatalog = mode === "all" || mode === "catalog";

  if (mode === "connected" && connections.length === 0) return null;

  return (
    <section
      aria-labelledby={showCatalog ? "investment-houses" : "investment-houses-connected"}
      className="space-y-3"
    >
      {showCatalog && (
        <div className="mb-2 flex items-center gap-1">
          <h3 id="investment-houses" className="text-base font-semibold">
            {t("groupInvestment")}
          </h3>
          <InfoTip text={t("investmentNote")} />
        </div>
      )}

      {showConnected && connections.length > 0 && (
        <div className="space-y-2">
          <h3
            id={showCatalog ? undefined : "investment-houses-connected"}
            className="text-base font-semibold"
          >
            {th("connectedHeading", { count: connections.length })}
          </h3>
          <ul className="divide-y divide-border/60">
            {connections.map((c) => {
              const h = INVESTMENT_HOUSES.find((x) => x.id === c.fundId);
              if (!h) return null;
              const houseName = locale === "he" ? h.name.he : h.name.en;
              const title = c.label ? `${houseName} · ${c.label}` : houseName;
              const busy = c.state === "running" || c.state === "otp";
              return (
                <SourceRow
                  key={c.id}
                  name={title}
                  color={h.color}
                  domain={h.domain}
                  tone={
                    c.state === "error" || (c.state === "idle" && c.lastError)
                      ? "error"
                      : c.lastSyncAt
                        ? "ok"
                        : "warn"
                  }
                  status={<span role="status">{statusLine(c)}</span>}
                  trailing={
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`${tc("manage")} · ${title}`}
                          />
                        }
                      >
                        <Ellipsis className="size-5" aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          disabled={busy}
                          onClick={() => act.mutate({ sync: c.id })}
                        >
                          <RefreshCw aria-hidden />
                          {t("syncShort")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void openEdit(c)}>
                          <Pencil aria-hidden />
                          {t("editLogin")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setConfirmDisconnectId(c.id)}
                        >
                          <Unplug aria-hidden />
                          {t("pensionDisconnect")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                >
                  {(confirmDisconnectId === c.id || c.state === "otp") && (
                    <>
                      {confirmDisconnectId === c.id && (
                        <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-muted/60 p-3 text-sm">
                          <span className="basis-full text-muted-foreground">
                            {th("deleteAssetsQuestion")}
                          </span>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setConfirmDisconnectId(null);
                              void deletePension(c.id, true).then(refresh);
                            }}
                          >
                            {th("disconnectDelete")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setConfirmDisconnectId(null);
                              void deletePension(c.id, false).then(refresh);
                            }}
                          >
                            {th("keepAssets")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDisconnectId(null)}
                          >
                            {t("pensionCancel")}
                          </Button>
                        </div>
                      )}
                      {c.state === "otp" && (
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            act.mutate({ otp: c.id, code: codes[c.id] ?? "" });
                          }}
                        >
                          <Input
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus
                            placeholder={t("pensionCode")}
                            aria-label={t("pensionCode")}
                            value={codes[c.id] ?? ""}
                            onChange={(e) => setCodes({ ...codes, [c.id]: e.target.value })}
                            required
                            className="max-w-48 min-w-0 flex-1"
                          />
                          <Button type="submit" className="shrink-0">
                            {t("pensionSend")}
                          </Button>
                        </form>
                      )}
                    </>
                  )}
                </SourceRow>
              );
            })}
          </ul>
        </div>
      )}

      {showCatalog && (
        <InstitutionGrid>
          {[...INVESTMENT_HOUSES]
            .sort((x, y) =>
              locale === "he"
                ? x.name.he.localeCompare(y.name.he, "he")
                : x.name.en.localeCompare(y.name.en, "en"),
            )
            .map((h) => {
              const name = locale === "he" ? h.name.he : h.name.en;
              const wired = isPensionFund(h.id);
              const count = connections.filter((c) => c.fundId === h.id).length;
              return (
                <InstitutionTile
                  key={h.id}
                  label={name}
                  color={h.color}
                  domain={h.domain}
                  labelFor={`${t("connect")} · ${name}`}
                  onClick={
                    wired
                      ? () => {
                          if (isPensionFund(h.id))
                            setForm({
                              fundId: h.id,
                              label: count > 0 ? `#${count + 1}` : "",
                              id: "",
                              phone: "",
                              username: "",
                              password: "",
                            });
                        }
                      : undefined
                  }
                  trailing={
                    wired ? (
                      <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <span className="shrink-0 text-caption text-muted-foreground">
                        {t("comingSoon")}
                      </span>
                    )
                  }
                />
              );
            })}
        </InstitutionGrid>
      )}

      <Dialog
        open={Boolean(form && editingHouse)}
        onOpenChange={(open) => {
          if (!open) setForm(null);
        }}
      >
        {form && editingHouse && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t("connect")} · {locale === "he" ? editingHouse.name.he : editingHouse.name.en}
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {LOGIN_FIELDS[form.fundId].includes("password")
                    ? t("pensionPasswordHint")
                    : INTERACTIVE[form.fundId]
                      ? t("pensionInteractive")
                      : t("pensionOtpHint")}
                </span>
                {editingHouse.domain && (
                  <a
                    href={`https://${editingHouse.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    dir="ltr"
                  >
                    {editingHouse.domain}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                )}
              </DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = form.label.trim();
                const finalLabel =
                  form.isChild && !trimmed.includes("ילד") && !trimmed.toLowerCase().includes("kid")
                    ? trimmed
                      ? `${trimmed} (${th("childSuffix")})`
                      : th("childAccount")
                    : trimmed;
                act.mutate({
                  ...(form.connectionId != null ? { connectionId: form.connectionId } : {}),
                  fundId: form.fundId,
                  label: finalLabel,
                  ...Object.fromEntries(LOGIN_FIELDS[form.fundId].map((f) => [f, form[f]])),
                });
              }}
            >
              <label className="grid gap-1 text-xs font-medium">
                {th("labelOptional")}
                <Input
                  type="text"
                  placeholder={th("labelPlaceholder")}
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(form.isChild)}
                  onChange={(e) => setForm({ ...form, isChild: e.target.checked })}
                  className="size-4 rounded border-border accent-primary"
                />
                {th("childAccountToggle")}
              </label>
              {LOGIN_FIELDS[form.fundId].map((f) => (
                <label key={f} className="grid gap-1 text-xs font-medium">
                  {t(FIELD_INPUTS[f].label)}
                  <Input
                    {...FIELD_INPUTS[f].props}
                    value={form[f]}
                    onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                    required
                  />
                </label>
              ))}
              <DialogFooter className="mt-2">
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>
                  {t("pensionCancel")}
                </Button>
                <Button type="submit" disabled={act.isPending}>
                  {t("connect")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      {showCatalog && <PensionReportImport />}
    </section>
  );
}
