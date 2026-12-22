"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Check, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchJSON } from "@/lib/api";
import {
  ONBOARDING_STEPS,
  phaseFor,
  type OnboardingProgressData,
  type OnboardingStep,
} from "@penny/core/onboarding";
import {
  DEFAULT_RISK_PROFILE,
  RISK_PROFILES,
  type RiskProfile,
} from "@penny/core/recommended-setup";

interface SetupStatus {
  isConfigured: boolean;
  hasBankCredentials: boolean;
  hasAIProvider: boolean;
}

interface Props {
  initialProgress: OnboardingProgressData;
  initialStatus: SetupStatus;
}

const OPTIONAL = new Set<OnboardingStep>([
  "profile",
  "household",
  "connect",
  "review",
  "essentials",
  "protect",
]);

export function V3SetupWizard({ initialProgress, initialStatus }: Props) {
  const t = useTranslations("v3SetupWizard");
  const router = useRouter();
  const [progress, setProgress] = useState(initialProgress);
  const [status, setStatus] = useState(initialStatus);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialProgress.answers);
  const [risk, setRisk] = useState<RiskProfile>(DEFAULT_RISK_PROFILE);
  const [aiProvider, setAiProvider] = useState<"none" | "ollama">(
    initialStatus.hasAIProvider ? "ollama" : "none",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const index = Math.max(0, ONBOARDING_STEPS.indexOf(progress.currentStep));
  const step = ONBOARDING_STEPS[index];
  const last = index === ONBOARDING_STEPS.length - 1;

  async function persist(
    next: OnboardingStep | "complete",
    statusValue: "active" | "done" | "skipped" = "done",
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await fetchJSON<{ success: boolean; progress: OnboardingProgressData }>(
        "/api/v3/setup/onboarding",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step: next, status: statusValue, answers }),
        },
      );
      setProgress(result.progress);
      return result.progress;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("saveFailed"));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    if (last) {
      const saved = await persist("complete", "done");
      if (saved) router.push("/v3");
      return;
    }
    await persist(step, "done");
  }

  async function skip() {
    if (last) {
      const saved = await persist("complete", "done");
      if (saved) router.push("/v3");
      return;
    }
    await persist(step, "skipped");
  }

  async function applyRecommended() {
    setBusy(true);
    setError("");
    try {
      await fetchJSON("/api/v3/setup/recommended", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ riskProfile: risk, options: { sync: true, reminders: true } }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function applyAi() {
    setBusy(true);
    setError("");
    try {
      await fetchJSON("/api/v3/setup/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: aiProvider,
          ...(aiProvider === "ollama"
            ? { ollamaUrl: "http://localhost:11434", ollamaModel: "llama3.2:3b" }
            : {}),
        }),
      });
      setStatus((s) => ({ ...s, hasAIProvider: aiProvider !== "none" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          {t(`phase_${phaseFor(step)}`)}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("stepOf", { current: index + 1, total: ONBOARDING_STEPS.length })}
        </p>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={ONBOARDING_STEPS.length}
          aria-valuenow={index + 1}
          aria-label={t("progress")}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${((index + 1) / ONBOARDING_STEPS.length) * 100}%` }}
          />
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{t(`step_${step}_title`)}</h2>
        <p className="text-sm text-muted-foreground">{t(`step_${step}_body`)}</p>

        {step === "profile" && (
          <label className="block space-y-1.5 text-sm font-medium">
            {t("profileName")}
            <Input
              value={typeof answers.displayName === "string" ? answers.displayName : ""}
              onChange={(e) => setAnswers((a) => ({ ...a, displayName: e.target.value }))}
              placeholder={t("profileNamePlaceholder")}
              autoComplete="given-name"
            />
          </label>
        )}

        {step === "household" && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("householdLabel")}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["single", "couple", "family"] as const).map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={answers.household === value ? "default" : "outline"}
                  aria-pressed={answers.household === value}
                  onClick={() => setAnswers((a) => ({ ...a, household: value }))}
                >
                  {t(`household_${value}`)}
                </Button>
              ))}
            </div>
          </fieldset>
        )}

        {step === "connect" && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/v3/import"
              className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t("importLink")}
            </Link>
            <Link
              href="/v3/sync"
              className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t("syncLink")}
            </Link>
            <span className="text-sm text-muted-foreground">
              {status.hasBankCredentials ? t("bankConnected") : t("bankLater")}
            </span>
          </div>
        )}

        {step === "review" && (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-background p-3">
              <dt className="text-muted-foreground">{t("summaryName")}</dt>
              <dd className="mt-1 font-medium">
                {typeof answers.displayName === "string" && answers.displayName.trim()
                  ? answers.displayName
                  : t("summaryEmpty")}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <dt className="text-muted-foreground">{t("summaryHousehold")}</dt>
              <dd className="mt-1 font-medium">
                {typeof answers.household === "string"
                  ? t(`household_${answers.household as "single" | "couple" | "family"}`)
                  : t("summaryEmpty")}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <dt className="text-muted-foreground">{t("summaryBank")}</dt>
              <dd className="mt-1 font-medium">
                {status.hasBankCredentials ? t("bankConnected") : t("bankLater")}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <dt className="text-muted-foreground">{t("summaryAi")}</dt>
              <dd className="mt-1 font-medium">
                {status.hasAIProvider ? t("aiConnected") : t("aiNotSet")}
              </dd>
            </div>
          </dl>
        )}

        {step === "essentials" && (
          <div className="space-y-3">
            <p className="text-sm font-medium">{t("recommendedTitle")}</p>
            <div
              className="grid gap-2 sm:grid-cols-3"
              role="radiogroup"
              aria-label={t("recommendedTitle")}
            >
              {RISK_PROFILES.map((profile) => (
                <button
                  key={profile}
                  type="button"
                  role="radio"
                  aria-checked={risk === profile}
                  onClick={() => setRisk(profile)}
                  className={`min-h-11 rounded-xl border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring ${
                    risk === profile
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background hover:bg-hover"
                  }`}
                >
                  {t(`risk_${profile}`)}
                </button>
              ))}
            </div>
            <p className="text-caption text-muted-foreground">{t("recommendedNote")}</p>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void applyRecommended()}
            >
              {t("applyRecommended")}
            </Button>
          </div>
        )}

        {step === "protect" && (
          <div className="space-y-3">
            <p className="text-sm font-medium">{t("aiTitle")}</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("aiTitle")}>
              {(["none", "ollama"] as const).map((provider) => (
                <Button
                  key={provider}
                  type="button"
                  variant={aiProvider === provider ? "default" : "outline"}
                  role="radio"
                  aria-checked={aiProvider === provider}
                  onClick={() => setAiProvider(provider)}
                >
                  {t(`ai_${provider}`)}
                </Button>
              ))}
            </div>
            <p className="text-caption text-muted-foreground">{t("aiNote")}</p>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void applyAi()}>
              {t("applyAi")}
            </Button>
          </div>
        )}

        {step === "done" && <p className="text-sm text-muted-foreground">{t("doneBody")}</p>}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={busy || index === 0}
          onClick={() => {
            const prev = ONBOARDING_STEPS[index - 1];
            if (prev) void persist(prev, "active");
          }}
        >
          <ArrowLeft className="me-1.5 size-4 rtl:rotate-180" aria-hidden />
          {t("back")}
        </Button>
        <div className="flex flex-wrap gap-2">
          {!last && OPTIONAL.has(step) && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void skip()}>
              <SkipForward className="me-1.5 size-4" aria-hidden />
              {t("skip")}
            </Button>
          )}
          <Button type="button" disabled={busy} onClick={() => void next()}>
            {last ? (
              <>
                <Check className="me-1.5 size-4" aria-hidden />
                {t("finish")}
              </>
            ) : (
              <>
                {t("next")}
                <ArrowRight className="ms-1.5 size-4 rtl:rotate-180" aria-hidden />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
