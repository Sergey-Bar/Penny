"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Eye, ShieldCheck } from "lucide-react";
import { fetchJSON } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Disclosure {
  provider: string | null;
  willSendFacts: boolean;
  sendsRawRows: boolean;
  redaction: {
    accounts: string;
    transactions: string;
    credentials: string;
  };
}

const loadDisclosure = () => fetchJSON<Disclosure>("/api/pip/what-sees");

/** Plain-language preview of exactly what leaves the machine; used before granting consent. */
export function ConsentPreview({ className }: { className?: string }) {
  const t = useTranslations("pip.consent");
  const disclosure = useQuery({ queryKey: ["pip-what-sees"], queryFn: loadDisclosure });
  const data = disclosure.data;

  return (
    <div className={cn("rounded-xl border border-border bg-card/60 p-3 text-caption", className)}>
      <p className="flex items-center gap-2 font-medium">
        <Eye className="size-4 text-primary" aria-hidden />
        {t("title")}
      </p>
      <p className="mt-1 text-pretty text-muted-foreground">
        {data?.provider === "ollama"
          ? t("local")
          : data?.willSendFacts
            ? t("willSend")
            : t("willNotSend")}
      </p>
      <ul className="mt-2 space-y-1 text-muted-foreground">
        <li className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-status-on-track" aria-hidden />
          {t(`accounts_${data?.redaction.accounts ?? "masked_to_last_4"}`)}
        </li>
        <li className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-status-on-track" aria-hidden />
          {t(`transactions_${data?.redaction.transactions ?? "aggregated_or_top_rows"}`)}
        </li>
        <li className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-status-on-track" aria-hidden />
          {t(`credentials_${data?.redaction.credentials ?? "never"}`)}
        </li>
      </ul>
    </div>
  );
}
