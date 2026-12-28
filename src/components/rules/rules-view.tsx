"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/icon-button";
import { Plus, Trash2, ListFilter, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { SectionShell, SettingCard } from "@/components/settings/section-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createRule,
  createRuleWithPast,
  deleteRule,
  getCategories,
  listRules,
  previewRule,
  undoRuleApplication,
} from "@/lib/api";
import {
  createRule as createV3Rule,
  createRuleWithPast as createV3RuleWithPast,
  deleteRule as deleteV3Rule,
  getCategories as getV3Categories,
  listRules as listV3Rules,
  previewRule as previewV3Rule,
  undoRuleApplication as undoV3RuleApplication,
} from "@/lib/api/v3-rules";
import { translateCategoryName } from "@/lib/i18n-data";
import {
  RULE_CONDITION_FIELDS,
  RULE_OPS_BY_FIELD,
  type Rule,
  type RuleActions,
  type RuleCondition,
  type RuleField,
  type RuleOp,
} from "@penny/core/rules";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

type RuleInput = Omit<Rule, "id">;
interface RulesApi {
  listRules: () => Promise<Rule[]>;
  createRule: (rule: RuleInput) => Promise<{ id: number }>;
  createRuleWithPast: (
    rule: RuleInput,
    applyToPast: boolean,
  ) => Promise<{ id: number; applied: number; undoToken: string | null }>;
  deleteRule: (id: number) => Promise<void>;
  previewRule: (rule: RuleInput) => Promise<{ count: number; sample: string[] }>;
  undoRuleApplication: (token: string) => Promise<unknown>;
  getCategories: () => Promise<{ id: number; name: string }[]>;
}

const LEGACY_RULES_API: RulesApi = {
  listRules,
  createRule,
  createRuleWithPast,
  deleteRule,
  previewRule,
  undoRuleApplication,
  getCategories: () => getCategories("expense"),
};
const V3_RULES_API: RulesApi = {
  listRules: listV3Rules,
  createRule: createV3Rule,
  createRuleWithPast: createV3RuleWithPast,
  deleteRule: deleteV3Rule,
  previewRule: previewV3Rule,
  undoRuleApplication: undoV3RuleApplication,
  getCategories: getV3Categories,
};

interface DraftCondition {
  key: number;
  field: RuleField;
  op: RuleOp;
  value: string;
}

const blankCondition = (key: number): DraftCondition => ({
  key,
  field: "merchant",
  op: "contains",
  value: "",
});
const needsValue = (op: RuleOp) => op !== "empty" && op !== "notEmpty";
const splitList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export function RulesView({
  mode = "legacy",
}: {
  /** "v3" reads the PostgreSQL routes; "legacy" keeps the v2.2 routes. */
  mode?: "legacy" | "v3";
} = {}) {
  const api = mode === "v3" ? V3_RULES_API : LEGACY_RULES_API;
  const t = useTranslations("rules");
  const tCat = useTranslations("categoriesSeeded");
  const [rules, setRules] = useState<Rule[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [conditions, setConditions] = useState<DraftCondition[]>([blankCondition(0)]);
  const [nextKey, setNextKey] = useState(1);
  const [match, setMatch] = useState<"all" | "any">("all");
  const [categoryId, setCategoryId] = useState("");
  const [kind, setKind] = useState("");
  const [addTags, setAddTags] = useState("");
  const [removeTags, setRemoveTags] = useState("");
  const [owner, setOwner] = useState("");
  const [businessPct, setBusinessPct] = useState("");
  const [note, setNote] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [excludeFromReports, setExcludeFromReports] = useState(false);
  const [stopOnMatch, setStopOnMatch] = useState(true);
  const [error, setError] = useState(false);
  const [missing, setMissing] = useState<"needValue" | "needTarget" | null>(null);
  const [applyToPast, setApplyToPast] = useState(true);
  const [fetchedPreview, setPreview] = useState<{ count: number; sample: string[] } | null>(null);

  const conditionsValid = conditions.every(
    (condition) => !needsValue(condition.op) || condition.value.trim() !== "",
  );
  const actionValues: Partial<RuleActions> = {};
  if (categoryId) actionValues.setCategory = Number(categoryId);
  if (kind) actionValues.setKind = kind as RuleActions["setKind"];
  if (splitList(addTags).length) actionValues.addTags = splitList(addTags);
  if (splitList(removeTags).length) actionValues.removeTags = splitList(removeTags);
  if (owner.trim()) actionValues.setOwner = owner.trim();
  if (businessPct.trim() !== "")
    actionValues.setBusinessPct = Number(businessPct.replace(",", "."));
  if (note.trim()) actionValues.setNote = note.trim();
  if (payeeName.trim()) actionValues.setPayeeName = payeeName.trim();
  if (excludeFromReports) actionValues.excludeFromReports = true;
  const hasAction = Object.keys(actionValues).length > 0;
  const draftReady = conditionsValid && hasAction;

  const buildRule = (): RuleInput => {
    const built: RuleCondition[] = conditions.map((condition) => ({
      field: condition.field,
      op: condition.op,
      ...(needsValue(condition.op)
        ? {
            value: condition.op === "in" ? splitList(condition.value) : condition.value.trim(),
          }
        : {}),
    }));
    return {
      conditions: built,
      match,
      actions: actionValues,
      stopOnMatch,
    };
  };

  // Live count of existing transactions the draft rule would change; debounced, and cleared while
  // the draft is incomplete or invalid.
  useEffect(() => {
    if (!draftReady) return;
    let stale = false;
    const timer = setTimeout(() => {
      api
        .previewRule(buildRule())
        .then((p) => !stale && setPreview(p))
        .catch(() => !stale && setPreview(null));
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    api,
    draftReady,
    conditions,
    match,
    categoryId,
    kind,
    addTags,
    removeTags,
    owner,
    businessPct,
    note,
    payeeName,
    excludeFromReports,
  ]);

  const refresh = useCallback(() => {
    api
      .listRules()
      .then(setRules)
      .catch(() => setError(true));
  }, [api]);

  useEffect(() => {
    refresh();
    api
      .getCategories()
      .then((c) => setCategories(c))
      .catch(() => {});
  }, [api, refresh]);

  const preview = draftReady ? fetchedPreview : null;

  const patchCondition = (key: number, patch: Partial<DraftCondition>) =>
    setConditions((list) =>
      list.map((condition) => (condition.key === key ? { ...condition, ...patch } : condition)),
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(false);
    const gap = !conditionsValid ? "needValue" : !hasAction ? "needTarget" : null;
    setMissing(gap);
    if (gap) {
      document.getElementById(gap === "needValue" ? "rule-value" : "rule-category")?.focus();
      return;
    }
    try {
      const { applied, undoToken } = await api.createRuleWithPast(buildRule(), applyToPast);
      if (applied > 0) {
        toast(t("appliedPast", { count: applied }), {
          action: undoToken
            ? {
                label: t("undo"),
                onClick: () =>
                  void api
                    .undoRuleApplication(undoToken)
                    .then(refresh)
                    .catch((e: unknown) => toast.error(e instanceof Error ? e.message : String(e))),
              }
            : undefined,
        });
      }
      setConditions([blankCondition(nextKey)]);
      setNextKey((key) => key + 1);
      refresh();
    } catch {
      setError(true);
    }
  }

  // Deleting acts at once; Undo recreates the same rule.
  async function remove(rule: Rule) {
    await api.deleteRule(rule.id);
    refresh();
    toast(t("deleted"), {
      action: {
        label: t("undo"),
        onClick: () =>
          void api
            .createRule({
              conditions: rule.conditions,
              actions: rule.actions,
              match: rule.match,
              stopOnMatch: rule.stopOnMatch,
              priority: rule.priority,
              enabled: rule.enabled,
              field: rule.field,
              op: rule.op,
              value: rule.value,
              categoryId: rule.categoryId,
              kind: rule.kind,
            })
            .then(refresh)
            .catch((e: unknown) => toast.error(e instanceof Error ? e.message : String(e))),
      },
    });
  }

  const categoryName = (id?: number) => {
    const name = categories.find((c) => c.id === id)?.name;
    return name ? translateCategoryName(name, tCat) : undefined;
  };
  const opLabel = (op: RuleOp) => (op === "empty" ? t("opEmpty") : t(op));
  const actionSummary = (r: Rule) => {
    const a = r.actions ?? {};
    const cat = categoryName(r.categoryId ?? a.setCategory);
    const k = r.kind ?? a.setKind;
    return [
      cat,
      k ? t(k) : null,
      a.addTags?.length ? `+${a.addTags.join(", ")}` : null,
      a.removeTags?.length ? `-${a.removeTags.join(", ")}` : null,
      a.setOwner ? `${t("owner")}: ${a.setOwner}` : null,
      a.setBusinessPct != null ? `${t("businessPct")}: ${a.setBusinessPct}%` : null,
      a.setNote ? `${t("note")}: ${a.setNote}` : null,
      a.setPayeeName ? `${t("payeeName")}: ${a.setPayeeName}` : null,
      a.excludeFromReports ? t("hideFromReports") : null,
    ]
      .filter(Boolean)
      .join(", ");
  };

  return (
    <SectionShell
      title={t("title")}
      description={t("description")}
      icon={<ListFilter aria-hidden />}
    >
      <SettingCard title={t("add")}>
        <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>{t("when")}</Label>
              {conditions.length > 1 && (
                <select
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={match}
                  onChange={(e) => setMatch(e.target.value as "all" | "any")}
                  aria-label={t("condition")}
                >
                  <option value="all">{t("matchAll")}</option>
                  <option value="any">{t("matchAny")}</option>
                </select>
              )}
            </div>
            {conditions.map((condition, index) => (
              <div key={condition.key} className="grid gap-2 sm:grid-cols-4">
                <select
                  id={index === 0 ? "rule-field" : `rule-field-${condition.key}`}
                  className={selectClass}
                  value={condition.field}
                  aria-label={t("when")}
                  onChange={(e) => {
                    const field = e.target.value as RuleField;
                    patchCondition(condition.key, {
                      field,
                      op: RULE_OPS_BY_FIELD[field][0],
                      value: "",
                    });
                  }}
                >
                  {RULE_CONDITION_FIELDS.map((field) => (
                    <option key={field} value={field}>
                      {t(field)}
                    </option>
                  ))}
                </select>
                <select
                  className={selectClass}
                  value={condition.op}
                  aria-label={t("condition")}
                  onChange={(e) => patchCondition(condition.key, { op: e.target.value as RuleOp })}
                >
                  {RULE_OPS_BY_FIELD[condition.field].map((op) => (
                    <option key={op} value={op}>
                      {opLabel(op)}
                    </option>
                  ))}
                </select>
                {needsValue(condition.op) ? (
                  condition.field === "kind" ? (
                    <select
                      className={selectClass}
                      value={condition.value}
                      aria-label={t("value")}
                      onChange={(e) => patchCondition(condition.key, { value: e.target.value })}
                    >
                      <option value="">{t("none")}</option>
                      {(["expense", "income", "transfer"] as const).map((k) => (
                        <option key={k} value={k}>
                          {t(k)}
                        </option>
                      ))}
                    </select>
                  ) : condition.field === "categoryId" ? (
                    <select
                      className={selectClass}
                      value={condition.value}
                      aria-label={t("value")}
                      onChange={(e) => patchCondition(condition.key, { value: e.target.value })}
                    >
                      <option value="">{t("none")}</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {translateCategoryName(c.name, tCat)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      id={index === 0 ? "rule-value" : `rule-value-${condition.key}`}
                      value={condition.value}
                      onChange={(e) => patchCondition(condition.key, { value: e.target.value })}
                      maxLength={200}
                      aria-label={t("value")}
                      placeholder={t("value")}
                      aria-invalid={
                        (missing === "needValue" && !condition.value.trim()) || undefined
                      }
                    />
                  )
                ) : (
                  <div className="hidden sm:block" />
                )}
                <div className="flex items-center">
                  {conditions.length > 1 && (
                    <IconButton
                      label={t("removeCondition")}
                      type="button"
                      onClick={() =>
                        setConditions((list) => list.filter((item) => item.key !== condition.key))
                      }
                    >
                      <X className="size-4" aria-hidden />
                    </IconButton>
                  )}
                </div>
              </div>
            ))}
            <div>
              <button
                type="button"
                className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm"
                onClick={() => {
                  setConditions((list) => [...list, blankCondition(nextKey)]);
                  setNextKey((key) => key + 1);
                }}
              >
                <Plus className="size-4" aria-hidden />
                {t("addCondition")}
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:col-span-2">
            <Label>{t("actions")}</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="rule-category">{t("setCategory")}</Label>
                <select
                  id="rule-category"
                  className={selectClass}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  aria-invalid={missing === "needTarget" || undefined}
                >
                  <option value="">{t("none")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {translateCategoryName(c.name, tCat)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-kind">{t("markAs")}</Label>
                <select
                  id="rule-kind"
                  className={selectClass}
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                >
                  <option value="">{t("none")}</option>
                  {(["expense", "income", "transfer"] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(k)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-add-tags">{t("addTags")}</Label>
                <Input
                  id="rule-add-tags"
                  value={addTags}
                  onChange={(e) => setAddTags(e.target.value)}
                  maxLength={200}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-remove-tags">{t("removeTags")}</Label>
                <Input
                  id="rule-remove-tags"
                  value={removeTags}
                  onChange={(e) => setRemoveTags(e.target.value)}
                  maxLength={200}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-owner">{t("owner")}</Label>
                <Input
                  id="rule-owner"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  maxLength={80}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-business">{t("businessPct")}</Label>
                <Input
                  id="rule-business"
                  value={businessPct}
                  onChange={(e) => setBusinessPct(e.target.value)}
                  inputMode="numeric"
                  maxLength={3}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-note">{t("note")}</Label>
                <Input
                  id="rule-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rule-payee">{t("payeeName")}</Label>
                <Input
                  id="rule-payee"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  maxLength={200}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={excludeFromReports}
                  onChange={(e) => setExcludeFromReports(e.target.checked)}
                />
                {t("hideFromReports")}
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={stopOnMatch}
                  onChange={(e) => setStopOnMatch(e.target.checked)}
                />
                {t("stopOnMatch")}
              </label>
            </div>
          </div>

          <div className="grid gap-2 sm:col-span-2">
            <p role="status" className="text-footnote text-muted-foreground">
              {preview ? t("previewCount", { count: preview.count }) : null}
              {preview && preview.sample.length > 0 ? (
                <span className="block">
                  {t("previewSample")}{" "}
                  {preview.sample.map((d, i) => (
                    <bdi key={i}>
                      {i ? ", " : ""}
                      {d}
                    </bdi>
                  ))}
                </span>
              ) : null}
            </p>
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 font-medium">
              {t("applyToPast")}
              <Switch checked={applyToPast} onCheckedChange={setApplyToPast} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <IconButton showLabel label={t("add")} variant="default" type="submit">
              <Plus className="size-4" aria-hidden />
            </IconButton>
            {missing ? (
              <span id="rule-missing" role="alert" className="ms-3 text-sm text-destructive">
                {t(missing)}
              </span>
            ) : null}
            {error ? (
              <span role="alert" className="ms-3 text-sm text-destructive">
                {t("saveFailed")}
              </span>
            ) : null}
          </div>
        </form>
      </SettingCard>

      <SettingCard title={t("title")}>
        {rules.length === 0 ? (
          <p className="py-1 text-footnote text-muted-foreground">{t("emptyHint")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rules.map((r) => {
              const list =
                r.conditions && r.conditions.length > 0
                  ? r.conditions
                  : r.field && r.op
                    ? [{ field: r.field, op: r.op, value: r.value ?? "" }]
                    : [];
              const label = list
                .map((c) =>
                  `${t(c.field)} ${opLabel(c.op)} ${Array.isArray(c.value) ? c.value.join(", ") : String(c.value ?? "")}`.trim(),
                )
                .join(r.match === "any" ? ` ${t("or")} ` : ` ${t("and")} `);
              return (
                <li key={r.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 break-words">
                    {label}
                    {` ${t("arrow")} `}
                    {actionSummary(r)}
                  </span>
                  <IconButton
                    label={t("deleteRule", { rule: label })}
                    className="text-destructive"
                    onClick={() => remove(r)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </SettingCard>
    </SectionShell>
  );
}
