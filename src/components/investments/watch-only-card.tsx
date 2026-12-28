"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import {
  addWatchOnlyWallet,
  deleteWatchOnlyWallet,
  getWatchOnlyWallets,
  syncWatchOnlyWallet,
} from "@/lib/api";

export function WatchOnlyCard() {
  const t = useTranslations("watchOnly");
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["watch-only"], queryFn: getWatchOnlyWallets });
  const [label, setLabel] = useState("");
  const [network, setNetwork] = useState("bitcoin");
  const [address, setAddress] = useState("");
  const wallets = query.data?.wallets ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ["watch-only"] });
  const add = () => {
    if (!label.trim() || !address.trim()) return;
    void addWatchOnlyWallet({ label: label.trim(), network, address: address.trim() })
      .then(() => {
        setLabel("");
        setAddress("");
        toast.success(t("added"));
        return refresh();
      })
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t("failed")));
  };
  return (
    <CardShell label={t("title")}>
      <div className="grid gap-3 px-4 pb-4">
        <p className="text-footnote text-muted-foreground">{t("hint")}</p>
        <div className="grid gap-2 sm:grid-cols-4">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t("label")}
            aria-label={t("label")}
          />
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            className="h-11 rounded-md border border-input bg-background px-2 text-sm"
            aria-label={t("network")}
          >
            {["bitcoin", "ethereum", "solana"].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t("address")}
            aria-label={t("address")}
            className="sm:col-span-2"
          />
        </div>
        <div>
          <button
            type="button"
            onClick={add}
            className="h-9 rounded-md border border-border px-3 text-sm"
          >
            {t("add")}
          </button>
        </div>
        {wallets.length > 0 && (
          <ul className="divide-y divide-border/60">
            {wallets.map((wallet) => (
              <li
                key={wallet.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="min-w-0 break-all">
                  <b>{wallet.label}</b> · {wallet.network} · {wallet.balance ?? "—"}{" "}
                  {wallet.valueUsd == null
                    ? `(${t("noPrice")})`
                    : `≈ $${wallet.valueUsd.toFixed(2)}`}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    className="text-caption underline"
                    onClick={() =>
                      void syncWatchOnlyWallet(wallet.id)
                        .then(refresh)
                        .catch(() => toast.error(t("failed")))
                    }
                  >
                    {t("sync")}
                  </button>
                  <button
                    type="button"
                    className="text-caption text-destructive underline"
                    onClick={() => void deleteWatchOnlyWallet(wallet.id).then(refresh)}
                  >
                    {t("remove")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </CardShell>
  );
}
