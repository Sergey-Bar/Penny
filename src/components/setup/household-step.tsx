"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { useProfiles } from "@/components/layout/workspace-switcher";
import { getSettings, updateSettings } from "@/lib/api";
import {
  EMPTY_HOUSEHOLD,
  INCOME_SHAPES,
  MONEY_STYLES,
  RELATIONSHIP_STATUSES,
  type Household,
  type HouseholdMember,
  type IncomeShape,
  type MemberRole,
  type MoneyStyle,
  type RelationshipStatus,
} from "@/lib/household";

const title = "font-semibold text-4xl leading-[1.08] tracking-tight text-balance";
const eyebrow = "text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground";
const chip =
  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring";

/** Family status and shape, without turning a single parent into a separate category. */
export function HouseholdStep({
  onComplete,
  onSkip,
}: {
  onComplete: () => void;
  onSkip?: () => void;
}) {
  const t = useTranslations("onboarding.household");
  const tOn = useTranslations("onboarding");
  const qc = useQueryClient();
  const { active } = useProfiles();
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });

  const base = settings.data?.household ?? EMPTY_HOUSEHOLD;
  const existingRoles = useMemo(
    () => new Set(base.members.map((member) => member.role)),
    [base.members],
  );
  const existingChildren = base.members.filter((member) => member.role === "child").length;
  const [status, setStatus] = useState<RelationshipStatus | null>(base.relationshipStatus);
  const [partner, setPartner] = useState(
    existingRoles.has("partner") ||
      status === "married" ||
      status === "commonLaw" ||
      base.moneyStyle != null,
  );
  const [children, setChildren] = useState(existingChildren);
  const [roommates, setRoommates] = useState(existingRoles.has("roommate"));
  const [parents, setParents] = useState(existingRoles.has("parent"));
  const [siblings, setSiblings] = useState(existingRoles.has("sibling"));
  const [income, setIncome] = useState<IncomeShape | null>(base.incomeShape);
  const [moneyStyle, setMoneyStyle] = useState<MoneyStyle | null>(base.moneyStyle);

  const save = useMutation({
    mutationFn: (household: Household) => updateSettings({ household }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      onComplete();
    },
    onError: () => toast.error(t("saveFailed")),
  });

  const submit = () => {
    const meName = active && active.name !== "Default" ? active.name : t("meFallback");
    const byRole = new Map<string, HouseholdMember[]>();
    for (const member of base.members) {
      byRole.set(member.role, [...(byRole.get(member.role) ?? []), member]);
    }
    const take = (role: MemberRole, fallbackId: string, fallbackName: string): HouseholdMember => {
      const found = byRole.get(role)?.shift();
      return found ?? { id: fallbackId, name: fallbackName, role, birthYear: null };
    };
    const existingMe = byRole.get("me")?.shift();
    const members: HouseholdMember[] = [
      {
        ...(existingMe ?? { id: "me", name: meName, role: "me" as const, birthYear: null }),
        name: meName,
      },
    ];
    if (partner) members.push(take("partner", "partner", t("memberPartner")));
    for (let i = 1; i <= children; i++)
      members.push(take("child", `child-${i}`, t("memberChild", { n: i })));
    if (roommates) members.push(take("roommate", "roommate", t("memberRoommate")));
    if (parents) members.push(take("parent", "parent", t("memberParent")));
    if (siblings) members.push(take("sibling", "sibling", t("memberSibling")));
    save.mutate({
      ...base,
      members,
      relationshipStatus: status,
      incomeShape: income,
      moneyStyle: partner ? moneyStyle : null,
    });
  };

  const statusOptions: { value: RelationshipStatus | null; key: string }[] = [
    ...RELATIONSHIP_STATUSES.map((value) => ({ value, key: value })),
    { value: null, key: "preferNotToSay" },
  ];

  return (
    <form
      className="mx-auto w-full max-w-[620px] space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <header className="space-y-2">
        <div className={eyebrow}>{tOn("stepHousehold")}</div>
        <h1 className={title}>{t("title")}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{t("body")}</p>
      </header>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("statusTitle")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {statusOptions.map((option) => {
            const selected = status === option.value;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setStatus(option.value)}
                className={`${chip} justify-center ${
                  selected
                    ? "border-primary bg-primary/10 text-strong"
                    : "border-border bg-card hover:bg-hover"
                }`}
              >
                {t(`status_${option.key}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("membersTitle")}</legend>
        <p className="-mt-1 text-footnote text-muted-foreground">{t("membersHint")}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={partner}
            onClick={() => {
              setPartner(!partner);
              if (partner) setMoneyStyle(null);
            }}
            className={`${chip} ${
              partner
                ? "border-primary bg-primary/10 text-strong"
                : "border-border bg-card hover:bg-hover"
            }`}
          >
            {t("memberPartner")}
          </button>
          <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-2">
            <span className="ps-2 text-sm font-medium">{t("children")}</span>
            <button
              type="button"
              aria-label={t("childLess")}
              onClick={() => setChildren(Math.max(0, children - 1))}
              className="grid size-9 place-items-center rounded-full hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-5 text-center text-sm font-semibold tabular-nums">
              {children}
            </span>
            <button
              type="button"
              aria-label={t("childMore")}
              onClick={() => setChildren(Math.min(8, children + 1))}
              className="grid size-9 place-items-center rounded-full hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </span>
          {(
            [
              [roommates, setRoommates, "memberRoommate"],
              [parents, setParents, "memberParents"],
              [siblings, setSiblings, "memberSiblings"],
            ] as const
          ).map(([value, setter, key]) => (
            <button
              key={key}
              type="button"
              aria-pressed={value}
              onClick={() => setter(!value)}
              className={`${chip} ${
                value
                  ? "border-primary bg-primary/10 text-strong"
                  : "border-border bg-card hover:bg-hover"
              }`}
            >
              {t(key)}
            </button>
          ))}
        </div>
        {status === "single" && children > 0 && (
          <p className="text-footnote text-muted-foreground">{t("singleParent")}</p>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("incomeTitle")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {INCOME_SHAPES.map((shape) => {
            const selected = income === shape;
            return (
              <button
                key={shape}
                type="button"
                aria-pressed={selected}
                onClick={() => setIncome(shape)}
                className={`${chip} justify-center ${
                  selected
                    ? "border-primary bg-primary/10 text-strong"
                    : "border-border bg-card hover:bg-hover"
                }`}
              >
                {t(`income_${shape}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      {partner && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("moneyTitle")}</legend>
          <div className="flex flex-wrap gap-2">
            {MONEY_STYLES.map((style) => {
              const selected = moneyStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMoneyStyle(style)}
                  className={`${chip} ${
                    selected
                      ? "border-primary bg-primary/10 text-strong"
                      : "border-border bg-card hover:bg-hover"
                  }`}
                >
                  {t(`money_${style}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <p className="rounded-2xl bg-muted/60 px-4 py-3 text-footnote leading-5 text-muted-foreground">
        {t("privacy")}
      </p>

      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          {onSkip && (
            <Button type="button" variant="ghost" size="lg" onClick={onSkip}>
              {tOn("later")}
            </Button>
          )}
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? tOn("saving") : tOn("next")} <Forward />
          </Button>
        </div>
      </footer>
    </form>
  );
}
