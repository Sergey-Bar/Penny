"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Copy, Download, RefreshCw, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

type SetupState = "unconfigured" | "transient" | "incomplete";

const SOURCE_COMMANDS = `npm run v3:db:migrate -- "$PENNY_DATABASE_URL"
npm run v3:db:seed -- "$PENNY_DATABASE_URL"
PENNY_V3=1 npm start`;
const DOCKER_COMMANDS = `cd deploy/v3
cp .env.example .env
docker compose up -d postgres migrate bootstrap app`;
const INCOMPLETE_COMMANDS = `npm run v3:db:migrate
npm run v3:db:bootstrap`;

function CommandBlock({
  title,
  note,
  commands,
}: {
  title: string;
  note?: string;
  commands: string;
}) {
  const t = useTranslations("v3Setup");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(commands);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
        </div>
        {commands ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void copy()}
            aria-label={`${t("copy")} — ${title}`}
          >
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
            {copied ? t("copied") : t("copy")}
          </Button>
        ) : null}
      </div>
      {commands ? (
        <pre dir="ltr" className="overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed">
          <code>{commands}</code>
        </pre>
      ) : null}
    </div>
  );
}

export function V3SetupState({ state, code }: { state: SetupState; code?: string }) {
  const t = useTranslations("v3Setup");
  const router = useRouter();
  const title =
    state === "unconfigured"
      ? t("titleUnconfigured")
      : state === "incomplete"
        ? t("titleIncomplete")
        : t("titleTransient");
  const body =
    state === "unconfigured"
      ? t("bodyUnconfigured")
      : state === "incomplete"
        ? t("bodyIncomplete")
        : t("bodyTransient");

  return (
    <div
      role={state === "unconfigured" ? "region" : "alert"}
      className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-border bg-card p-6"
      data-setup-state={state}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Terminal className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {t("eyebrow")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
          {code ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {t("errorCode")}: <code dir="ltr">{code}</code>
            </p>
          ) : null}
        </div>
      </div>

      {state === "unconfigured" ? (
        <div className="space-y-3">
          <CommandBlock
            title={t("sourceTitle")}
            note={t("sourceNote")}
            commands={SOURCE_COMMANDS}
          />
          <CommandBlock
            title={t("dockerTitle")}
            note={t("dockerNote")}
            commands={DOCKER_COMMANDS}
          />
          <CommandBlock title={t("desktopTitle")} note={t("desktopNote")} commands="" />
        </div>
      ) : null}

      {state === "incomplete" ? (
        <div className="space-y-3">
          <p className="text-sm">{t("incompleteHint")}</p>
          <CommandBlock
            title={t("commandsTitle")}
            note={t("commandsNote")}
            commands={INCOMPLETE_COMMANDS}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="size-4" aria-hidden />
          {t("retry")}
        </Button>
        <a
          href="/api/v3/diagnostics"
          download
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Download className="size-4" aria-hidden />
          {t("diagnostics")}
        </a>
      </div>
      <p className="text-xs text-muted-foreground">{t("diagnosticsHint")}</p>
    </div>
  );
}
