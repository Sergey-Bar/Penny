"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { fetchJSON } from "@/lib/api";

export interface ConnectionCard {
  id: number;
  provider: string;
  engine: string | null;
  label: string;
  authKind: string;
  status: string;
  sourceTier: string;
  scopes: string[];
  tokenExpiresAt: string | null;
  consentExpiresAt: string | null;
  lastSuccessAt: string | null;
}

export interface ProviderOption {
  id: string;
  name: string;
  auth: string;
  sourceTier: string | null;
  region: string | null;
  cost: string | null;
  setupDifficulty: string | null;
  licenceLabel: string | null;
  bringYourOwn: boolean;
}

export interface EngineOption {
  id: string;
  name: string;
  providerIds: readonly string[];
  licence: string;
  maturity: string;
}

export function ConnectionsClient({
  connections,
  providers,
  engines,
  preferences,
}: {
  connections: ConnectionCard[];
  providers: ProviderOption[];
  engines: EngineOption[];
  preferences: { provider: string; chosenEngine: string; dryRunReference: string | null }[];
}) {
  const t = useTranslations("finance360");
  const router = useRouter();
  const [provider, setProvider] = useState(providers[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [prefProvider, setPrefProvider] = useState("isracard");
  const [prefEngine, setPrefEngine] = useState("israeli-bank-scrapers");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedProvider = providers.find((row) => row.id === provider);
  const enginesForPref = engines.filter((engine) => engine.providerIds.includes(prefProvider));

  async function addConnection() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await fetchJSON("/api/v3/finance360/connections", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider,
          label,
          authKind:
            selectedProvider?.auth === "oauth"
              ? "oauth"
              : selectedProvider?.auth === "jwt"
                ? "jwt"
                : "api_key",
          sourceTier: selectedProvider?.sourceTier ?? "byop",
          licenceLabel: selectedProvider?.licenceLabel ?? null,
        }),
      });
      setMessage(t("saved"));
      setLabel("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function savePreference() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await fetchJSON("/api/v3/finance360/engine-preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: prefProvider, chosenEngine: prefEngine }),
      });
      setMessage(t("saved"));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("connections")}</h2>
        <p className="text-sm text-muted-foreground">{t("connectionIntro")}</p>
        {connections.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noConnections")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {connections.map((connection) => (
              <li
                key={connection.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                <span className="font-medium">
                  {connection.provider}
                  {connection.engine ? ` · ${connection.engine}` : ""}
                  {connection.label ? ` · ${connection.label}` : ""}
                </span>
                <span className="text-muted-foreground">
                  {connection.authKind} · {connection.sourceTier} · {connection.status}
                  {connection.lastSuccessAt
                    ? ` · ${t("lastSuccess")}: ${connection.lastSuccessAt}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="font-semibold">{t("createConnection")}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="block text-muted-foreground">{t("provider")}</span>
            <select
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
            >
              {providers.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} ({row.sourceTier ?? "byop"}, {row.auth})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-muted-foreground">{t("label")}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={80}
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy || !provider}
              onClick={addConnection}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {t("add")}
            </button>
          </div>
        </div>
        {selectedProvider ? (
          <p className="text-xs text-muted-foreground">
            {selectedProvider.licenceLabel ?? ""}{" "}
            {selectedProvider.region ? `· ${selectedProvider.region}` : ""}{" "}
            {selectedProvider.cost ? `· ${selectedProvider.cost}` : ""}{" "}
            {selectedProvider.setupDifficulty ? `· ${selectedProvider.setupDifficulty}` : ""}
          </p>
        ) : null}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="font-semibold">{t("enginePreference")}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="block text-muted-foreground">{t("provider")}</span>
            <select
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
              value={prefProvider}
              onChange={(event) => {
                setPrefProvider(event.target.value);
                const options = engines.filter((engine) =>
                  engine.providerIds.includes(event.target.value),
                );
                setPrefEngine(options[0]?.id ?? "");
              }}
            >
              {[...new Set(engines.flatMap((engine) => engine.providerIds))].map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-muted-foreground">{t("chosenEngine")}</span>
            <select
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
              value={prefEngine}
              onChange={(event) => setPrefEngine(event.target.value)}
            >
              {enginesForPref.map((engine) => (
                <option key={engine.id} value={engine.id}>
                  {engine.name} ({engine.maturity})
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy || !prefEngine}
              onClick={savePreference}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              {t("save")}
            </button>
          </div>
        </div>
        {preferences.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            {preferences.map((pref) => `${pref.provider}: ${pref.chosenEngine}`).join(" · ")}
          </p>
        ) : null}
        {message ? <p className="text-xs text-emerald-600">{message}</p> : null}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </section>
    </div>
  );
}
