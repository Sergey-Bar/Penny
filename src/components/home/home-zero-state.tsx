"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Landmark, LockKeyhole, Sparkles, Upload } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { markProfileChosen } from "@/components/layout/workspace-switcher";
import { startDemo } from "@/lib/demo";

/** A friendly Penny face: the first-run illustration, drawn inline and never fetched. */
function PennyHello() {
  return (
    <svg viewBox="0 0 180 150" className="h-32 w-40" role="presentation" focusable="false">
      <defs>
        <radialGradient id="penny-zero-glow" cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="76" rx="82" ry="66" fill="url(#penny-zero-glow)" />
      <path
        d="M90 24v-9"
        stroke="var(--primary)"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.75"
      />
      <circle cx="90" cy="13" r="5" fill="var(--primary)" opacity="0.8" />
      <rect
        x="34"
        y="30"
        width="112"
        height="96"
        rx="38"
        fill="var(--accent-color)"
        opacity="0.16"
      />
      <rect
        x="38"
        y="34"
        width="104"
        height="88"
        rx="34"
        fill="var(--card)"
        stroke="var(--primary)"
        strokeWidth="2.5"
        strokeOpacity="0.5"
      />
      <ellipse cx="71" cy="72" rx="8.5" ry="11" fill="var(--foreground)" opacity="0.86" />
      <ellipse cx="109" cy="72" rx="8.5" ry="11" fill="var(--foreground)" opacity="0.86" />
      <circle cx="74" cy="68" r="2.6" fill="var(--card)" />
      <circle cx="112" cy="68" r="2.6" fill="var(--card)" />
      <path
        d="M77 92c7 7 19 7 26 0"
        stroke="var(--foreground)"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
      <path
        d="M53 61c4-5 10-5 14 0M103 61c4-5 10-5 14 0"
        stroke="var(--foreground)"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
        opacity="0.35"
      />
      <g fill="var(--primary)" opacity="0.8">
        <path d="M24 55l2.2 5.8L32 63l-5.8 2.2L24 71l-2.2-5.8L16 63l5.8-2.2z" />
        <path d="M152 40l1.7 4.3 4.3 1.7-4.3 1.7-1.7 4.3-1.7-4.3-4.3-1.7 4.3-1.7z" />
      </g>
    </svg>
  );
}

/**
 * First-run Home before anything is connected: one intentional card instead of a wall of ₪0 tiles.
 * Quick start and the setup checklist stay below/next to it.
 */
export function HomeZeroState() {
  const t = useTranslations("home.zeroState");
  const router = useRouter();
  const qc = useQueryClient();
  const demo = useMutation({
    mutationFn: () => startDemo(),
    onSuccess: () => {
      markProfileChosen();
      void qc.invalidateQueries();
      router.push("/");
      router.refresh();
    },
  });

  return (
    <div data-testid="home-zero-state">
      <EmptyState
        illustration={<PennyHello />}
        title={t("title")}
        body={t("body")}
        action={
          <Link
            href="/settings/connections?tab=add"
            className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}
          >
            <Landmark aria-hidden />
            {t("connectBank")}
          </Link>
        }
        secondary={
          <>
            <Link
              href="/settings/connections?tab=import"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "w-full sm:w-auto",
              })}
            >
              <Upload aria-hidden />
              {t("importFile")}
            </Link>
            <button
              type="button"
              onClick={() => demo.mutate()}
              disabled={demo.isPending}
              className={buttonVariants({
                variant: "ghost",
                size: "lg",
                className: "w-full text-primary sm:w-auto",
              })}
            >
              <Sparkles aria-hidden />
              {demo.isPending ? t("startingDemo") : t("demo")}
            </button>
          </>
        }
        footnote={
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="size-3.5" aria-hidden />
            {t("privacy")}
          </span>
        }
      />
      {demo.isError && (
        <p role="alert" className="mt-2 text-center text-sm text-expense">
          {t("demoFailed")}
        </p>
      )}
    </div>
  );
}
