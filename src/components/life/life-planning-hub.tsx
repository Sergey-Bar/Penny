"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Baby, Compass, Heart, Medal, ScrollText } from "lucide-react";
import { Fold, FoldList } from "@/components/ui/fold";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  birthLeavePlan,
  carePlan,
  childPlan,
  coachingMode,
  estateChecklist,
  serviceGrantStatus,
  stageScenario,
  weddingPlan,
} from "@/lib/life-hub";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";

export function LifePlanningHub() {
  const t = useTranslations("lifePlanning");
  const locale = useLocale();
  const today = israelToday();
  const [child, setChild] = useState({ birthYear: "2024", allowance: "200", budget: "1500" });
  const [service, setService] = useState({ releaseDate: "2026-03-01", months: "32", grant: "100" });
  const [couple, setCouple] = useState({
    guests: "300",
    cost: "350",
    gift: "250",
    budget: "80000",
    leaveMonths: "3",
    replacement: "75",
    salary: "12000",
  });
  const [estate, setEstate] = useState({
    hasWill: false,
    hasPOA: false,
    beneficiaries: false,
    guardianship: false,
    inventory: false,
    careCost: "12000",
    careYears: "3",
    coverage: "4000",
  });
  const [stage, setStage] = useState("home");
  const money = (value: number) => shekels(Math.round(value), locale);

  const childResult = useMemo(
    () =>
      childPlan({
        memberId: "child",
        name: t("child"),
        birthYear: Number(child.birthYear) || 0,
        monthlyAllowance: Number(child.allowance) || 0,
        monthlyBudget: Number(child.budget) || 0,
      }),
    [child, t],
  );
  const serviceResult = useMemo(
    () =>
      serviceGrantStatus(
        {
          releaseDate: service.releaseDate,
          serviceMonths: Number(service.months) || 0,
          monthlyGrant: Number(service.grant) || 0,
        },
        today,
      ),
    [service, today],
  );
  const wedding = useMemo(
    () =>
      weddingPlan({
        budget: Number(couple.budget) || 0,
        guests: Number(couple.guests) || 0,
        costPerGuest: Number(couple.cost) || 0,
        avgGift: Number(couple.gift) || 0,
      }),
    [couple],
  );
  const leave = useMemo(
    () =>
      birthLeavePlan({
        months: Number(couple.leaveMonths) || 0,
        replacementPct: Number(couple.replacement) || 0,
        monthlySalary: Number(couple.salary) || 0,
      }),
    [couple],
  );
  const checks = estateChecklist({
    hasWill: estate.hasWill,
    hasPOA: estate.hasPOA,
    beneficiariesReviewed: estate.beneficiaries,
    guardianshipSet: estate.guardianship,
    hasDigitalInventory: estate.inventory,
  });
  const care = carePlan({
    monthlyCost: Number(estate.careCost) || 0,
    years: Number(estate.careYears) || 0,
    coverageMonthly: Number(estate.coverage) || 0,
  });
  const mode = coachingMode({
    gentle: false,
    hasRecentHardEvent: false,
    focusStage: stage === "jobLoss" || stage === "divorce",
  });
  const scenario = stageScenario(stage);
  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    inputMode: "decimal" | "numeric" = "decimal",
  ) => (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  return (
    <FoldList>
      <Fold title={t("childTitle")} Icon={Baby}>
        <div className="grid gap-3 sm:grid-cols-3">
          {field(
            "child-year",
            t("birthYear"),
            child.birthYear,
            (v) => setChild({ ...child, birthYear: v }),
            "numeric",
          )}
          {field("child-allowance", t("allowance"), child.allowance, (v) =>
            setChild({ ...child, allowance: v }),
          )}
          {field("child-budget", t("budget"), child.budget, (v) =>
            setChild({ ...child, budget: v }),
          )}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-3">
            <div>
              <dt className="text-caption text-muted-foreground">{t("stage")}</dt>
              <dd>{t(`childStage_${childResult.stage}`)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("stateAccount18")}</dt>
              <dd className="tabular-nums">{money(childResult.stateAccountAt18)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("allowanceCovers")}</dt>
              <dd className="tabular-nums">{childResult.allowanceCoversPct}%</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("teenMode")}</dt>
              <dd>
                {childResult.teenMode ? money(childResult.teenMode.monthlyLimit) : t("notYet")}
              </dd>
            </div>
          </dl>
        </div>
      </Fold>

      <Fold title={t("serviceTitle")} Icon={Medal}>
        <div className="grid gap-3 sm:grid-cols-3">
          {field("service-date", t("releaseDate"), service.releaseDate, (v) =>
            setService({ ...service, releaseDate: v }),
          )}
          {field(
            "service-months",
            t("serviceMonths"),
            service.months,
            (v) => setService({ ...service, months: v }),
            "numeric",
          )}
          {field("service-grant", t("monthlyGrant"), service.grant, (v) =>
            setService({ ...service, grant: v }),
          )}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-3">
            <div>
              <dt className="text-caption text-muted-foreground">{t("grantStatus")}</dt>
              <dd>{serviceResult.eligible ? t("eligible") : t("notEligible")}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("grantAmount")}</dt>
              <dd className="tabular-nums">{money(serviceResult.amount)}</dd>
            </div>
          </dl>
        </div>
      </Fold>

      <Fold title={t("coupleTitle")} Icon={Heart}>
        <div className="grid gap-3 sm:grid-cols-3">
          {field(
            "couple-guests",
            t("guests"),
            couple.guests,
            (v) => setCouple({ ...couple, guests: v }),
            "numeric",
          )}
          {field("couple-cost", t("costPerGuest"), couple.cost, (v) =>
            setCouple({ ...couple, cost: v }),
          )}
          {field("couple-gift", t("avgGift"), couple.gift, (v) =>
            setCouple({ ...couple, gift: v }),
          )}
          {field("couple-budget", t("weddingBudget"), couple.budget, (v) =>
            setCouple({ ...couple, budget: v }),
          )}
          {field(
            "couple-leave",
            t("leaveMonths"),
            couple.leaveMonths,
            (v) => setCouple({ ...couple, leaveMonths: v }),
            "numeric",
          )}
          {field("couple-salary", t("salary"), couple.salary, (v) =>
            setCouple({ ...couple, salary: v }),
          )}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-3">
            <div>
              <dt className="text-caption text-muted-foreground">{t("weddingNet")}</dt>
              <dd className="tabular-nums">{money(wedding.netCost)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("leaveGap")}</dt>
              <dd className="tabular-nums">{money(leave.totalGap)}</dd>
            </div>
          </dl>
        </div>
      </Fold>

      <Fold title={t("estateTitle")} Icon={ScrollText}>
        <div className="space-y-3">
          <ul className="grid gap-2 sm:grid-cols-2">
            {checks.map((check) => (
              <li key={check.id} className="flex items-center gap-2 text-footnote">
                <input
                  id={`estate-${check.id}`}
                  type="checkbox"
                  checked={check.done}
                  onChange={(event) =>
                    setEstate({
                      ...estate,
                      [check.id === "will" ? "hasWill" : check.id === "poa" ? "hasPOA" : check.id]:
                        event.target.checked,
                    })
                  }
                />
                <label htmlFor={`estate-${check.id}`}>{check.label}</label>
              </li>
            ))}
          </ul>
          <div className="grid gap-3 sm:grid-cols-3">
            {field("care-cost", t("careCost"), estate.careCost, (v) =>
              setEstate({ ...estate, careCost: v }),
            )}
            {field(
              "care-years",
              t("careYears"),
              estate.careYears,
              (v) => setEstate({ ...estate, careYears: v }),
              "numeric",
            )}
            {field("care-coverage", t("careCoverage"), estate.coverage, (v) =>
              setEstate({ ...estate, coverage: v }),
            )}
          </div>
          <p className="text-footnote text-muted-foreground">
            {t("careGap", { gap: money(care.totalGap), funded: care.fundedPct })}
          </p>
        </div>
      </Fold>

      <Fold title={t("coachingTitle")} Icon={Compass}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="coaching-stage">{t("stage")}</Label>
            <Select value={stage} onValueChange={(value) => setStage(value ?? "home")}>
              <SelectTrigger id="coaching-stage">
                <SelectValue>{(v: string) => t(`stage_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {["birth", "home", "wedding", "retirement", "divorce", "jobLoss"].map((id) => (
                  <SelectItem key={id} value={id}>
                    {t(`stage_${id}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-caption text-muted-foreground">{t("mode")}</p>
            <p className="font-medium">{t(`mode_${mode}`)}</p>
          </div>
          {scenario && (
            <p className="text-footnote text-muted-foreground sm:col-span-2">{scenario.prompt}</p>
          )}
        </div>
      </Fold>
    </FoldList>
  );
}
