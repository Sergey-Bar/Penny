"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  clearEmailIngest,
  getEmailIngest,
  pollEmailIngest,
  saveEmailIngest,
  type EmailIngestStatus,
} from "@/lib/api-email";
import { formatDateTime } from "@/lib/formatters";
import { Mail } from "lucide-react";
import { Fold } from "@/components/ui/fold";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/** Local IMAP mailbox: app password, sender allowlist, an alert parser and statement attachments. */
export function EmailIngestCard() {
  const t = useTranslations("settings.emailIngest");
  const locale = useLocale();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["email-ingest"], queryFn: getEmailIngest });
  const [confirmClear, setConfirmClear] = useState(false);

  const poll = useMutation({
    mutationFn: pollEmailIngest,
    onSuccess: (result) =>
      toast.success(
        t("pollDone", {
          alerts: result.alerts,
          attachments: result.attachments,
          errors: result.errors,
        }),
      ),
    onError: () => toast.error(t("pollFailed")),
  });
  const clear = useMutation({
    mutationFn: clearEmailIngest,
    onSuccess: () => {
      toast.success(t("cleared"));
      setConfirmClear(false);
      void qc.invalidateQueries({ queryKey: ["email-ingest"] });
    },
    onError: () => toast.error(t("saveFailed")),
  });

  if (!data) return null;
  const when = data.lastPollAt ? formatDateTime(data.lastPollAt, locale) : t("never");
  return (
    <Fold title={t("title")} hint={t("description")} Icon={Mail}>
      <div className="space-y-4">
        <EmailIngestForm key={data.user ?? "new"} initial={data} />

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <Button
            variant="outline"
            disabled={!data.configured || poll.isPending}
            onClick={() => poll.mutate()}
          >
            {t("checkNow")}
          </Button>
          {confirmClear ? (
            <>
              <Button
                variant="destructive"
                disabled={clear.isPending}
                onClick={() => clear.mutate()}
              >
                {t("confirmDisconnect")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                {t("cancel")}
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              disabled={!data.configured}
              onClick={() => setConfirmClear(true)}
            >
              {t("disconnect")}
            </Button>
          )}
          <span className="text-caption text-muted-foreground">{t("lastPoll", { when })}</span>
        </div>
        {data.lastError && (
          <p role="alert" className="text-sm text-destructive">
            {data.lastError}
          </p>
        )}
      </div>
    </Fold>
  );
}

function EmailIngestForm({ initial }: { initial: EmailIngestStatus }) {
  const t = useTranslations("settings.emailIngest");
  const qc = useQueryClient();
  const [host, setHost] = useState(initial.host ?? "");
  const [port, setPort] = useState(String(initial.port ?? 993));
  const [secure, setSecure] = useState(initial.secure);
  const [user, setUser] = useState(initial.user ?? "");
  const [password, setPassword] = useState("");
  const [folder, setFolder] = useState(initial.folder);
  const [senders, setSenders] = useState(initial.allowedSenders.join("\n"));
  const [enabled, setEnabled] = useState(initial.configured ? initial.enabled : true);

  const save = useMutation({
    mutationFn: () =>
      saveEmailIngest({
        host,
        port: Number(port),
        secure,
        user,
        password: password || undefined,
        folder,
        allowedSenders: senders,
        enabled,
      }),
    onSuccess: (status) => {
      toast.success(t("saved"));
      setPassword("");
      qc.setQueryData(["email-ingest"], status);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("saveFailed")),
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="email-ingest-enabled">{t("enabled")}</Label>
        <Switch id="email-ingest-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <div className="space-y-1.5">
          <Label htmlFor="email-ingest-host">{t("host")}</Label>
          <Input
            id="email-ingest-host"
            dir="ltr"
            value={host}
            onChange={(event) => setHost(event.target.value)}
            placeholder="imap.gmail.com"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email-ingest-port">{t("port")}</Label>
          <Input
            id="email-ingest-port"
            dir="ltr"
            inputMode="numeric"
            value={port}
            onChange={(event) => setPort(event.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="email-ingest-secure">{t("secure")}</Label>
        <Switch id="email-ingest-secure" checked={secure} onCheckedChange={setSecure} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email-ingest-user">{t("user")}</Label>
        <Input
          id="email-ingest-user"
          dir="ltr"
          value={user}
          onChange={(event) => setUser(event.target.value)}
          autoComplete="username"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email-ingest-password">{t("appPassword")}</Label>
        <Input
          id="email-ingest-password"
          dir="ltr"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={initial.configured ? t("keepPassword") : ""}
          autoComplete="new-password"
        />
        <p className="text-caption text-muted-foreground">{t("appPasswordHint")}</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email-ingest-folder">{t("folder")}</Label>
        <Input
          id="email-ingest-folder"
          dir="ltr"
          value={folder}
          onChange={(event) => setFolder(event.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email-ingest-senders">{t("allowedSenders")}</Label>
        <textarea
          id="email-ingest-senders"
          dir="ltr"
          rows={3}
          value={senders}
          onChange={(event) => setSenders(event.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
          placeholder={"alerts@bank.co.il\n@card.co.il"}
        />
        <p className="text-caption text-muted-foreground">{t("allowedSendersHint")}</p>
      </div>

      <Button type="submit" disabled={save.isPending}>
        {t("save")}
      </Button>
    </form>
  );
}
