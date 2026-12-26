import { buildRecommendation, type Recommendation } from "@penny/core/finance360";

/**
 * Deterministic, idempotent trigger evaluation for Home/Inbox recommendations. Every trigger
 * produces an evidence-backed recommendation with a stable dedupe key; running the same context
 * twice yields the same keys, and no sensitive fact value is ever copied into evidence.
 */

interface TriggerDocument {
  id: string;
  type: string;
  uploadedAt: string;
  memberId?: number;
}

interface TriggerEntitlement {
  catalogId: string;
  status: string;
  missingFacts?: string[];
  deadline?: string | null;
}

interface TriggerPolicy {
  id: string;
  kind?: string;
  type?: string;
  monthlyPremium?: number | null;
  renewalDate?: string | null;
  beneficiary?: string | null;
}

interface TriggerPremium {
  id?: string;
  policyId?: string | null;
  amount: number;
  date: string;
  description?: string;
}

interface TriggerDeposit {
  catalogId: string;
  amount: number;
  date: string;
}

interface TriggerFee {
  wrapper: string;
  currentFeePct: number;
  benchmarkFeePct: number;
}

interface TriggerConflict {
  id: string;
  kind: string;
  status: string;
}

interface TriggerContext {
  asOf: string;
  memberId?: number;
  events?: string[];
  documents?: TriggerDocument[];
  payslips?: { period: string; net: number }[];
  entitlements?: TriggerEntitlement[];
  policies?: TriggerPolicy[];
  premiums?: TriggerPremium[];
  deposits?: TriggerDeposit[];
  reserve?: { days: number; lastReportedAt?: string | null };
  fees?: TriggerFee[];
  conflicts?: TriggerConflict[];
}

const DAY_MS = 86_400_000;
const SAFE_EVENT_TYPES = new Set([
  "job_loss",
  "divorce",
  "separation",
  "bereavement",
  "caregiving",
  "birth",
  "new_parent",
  "retirement",
  "disability",
  "aliyah",
]);
const DEPOSIT_CATALOGS = new Set(["btl.child_allowance", "btl.old_age_pension", "btl.survivors"]);
const LIFE_TYPES = new Set(["term_life", "mortgage_life", "life", "mortgage_life"]);
const SENSITIVE_KEY = /health|medical|national_id|id_number|password|token|secret/i;

function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / DAY_MS);
}

function safeEvidence(label: string, factKey?: string) {
  return {
    kind: "fact" as const,
    label,
    factKey: factKey ?? undefined,
    source: "trigger_engine",
  };
}

export function evaluateTriggers(ctx: TriggerContext): Recommendation[] {
  const out: Recommendation[] = [];
  const base = {
    kind: "rights" as const,
    missingFacts: [] as string[],
    estimate: null,
    confidence: 0.7,
    source: "trigger_engine",
    asOf: ctx.asOf,
    memberId: ctx.memberId != null ? String(ctx.memberId) : null,
  };
  const push = (
    input: Omit<
      Parameters<typeof buildRecommendation>[0],
      "asOf" | "source" | "memberId" | "evidence"
    > & {
      evidence?: Parameters<typeof buildRecommendation>[0]["evidence"];
    },
  ) => {
    out.push(
      buildRecommendation(
        {
          ...base,
          ...input,
          evidence: input.evidence ?? [safeEvidence(input.dedupeKey ?? input.title)],
          source: "trigger_engine",
          asOf: ctx.asOf,
          memberId: ctx.memberId != null ? String(ctx.memberId) : null,
        },
        ctx.asOf,
      ),
    );
  };

  // Life events open gentle mode with a safety-first action.
  for (const event of [...new Set(ctx.events ?? [])].filter((value) =>
    SAFE_EVENT_TYPES.has(value),
  )) {
    const gentle = ["job_loss", "divorce", "separation", "bereavement"].includes(event);
    push({
      kind: gentle ? "safety" : "document",
      title: gentle
        ? `Life event: ${event.replace(/_/g, " ")}`
        : `Life event to review: ${event.replace(/_/g, " ")}`,
      why: gentle
        ? "A significant life event was recorded. Gentle mode ranks safety, cash and documents first."
        : "A life event was recorded; check whether rights, playbooks or facts need an update.",
      evidence: [safeEvidence(`events.type:${event}`)],
      confidence: 0.9,
      nextAction: gentle
        ? "Open the life playbook and start with safety, cash and documents."
        : "Open the life playbook for this event.",
      deepLink: "/life",
      dedupeKey: `trigger:event:${event}`,
      effort: 0.3,
    });
  }

  // Recently uploaded document.
  for (const document of ctx.documents ?? []) {
    const age = daysBetween(document.uploadedAt.slice(0, 10), ctx.asOf);
    if (age === null || age < 0 || age > 7) continue;
    push({
      kind: "document",
      title: `Review uploaded document: ${document.type}`,
      why: "A document was uploaded in the last seven days; confirm it updates the right fact or entitlement check.",
      evidence: [safeEvidence(`document:${document.type}`, undefined)],
      confidence: 0.75,
      nextAction: "Open the vault and confirm what the document answers.",
      deepLink: "/vault",
      dedupeKey: `trigger:document:${document.id}`,
      effort: 0.2,
    });
  }

  // Payslip import.
  for (const payslip of ctx.payslips ?? []) {
    push({
      kind: "missing_fact",
      title: `Review payslip for ${payslip.period}`,
      why: "A payslip was imported; check income, tax credit points and pension deposits.",
      evidence: [safeEvidence(`payslip:${payslip.period}`)],
      missingFacts: ["income.monthly"],
      confidence: 0.7,
      nextAction: "Open the payslip page and confirm the facts it should update.",
      deepLink: "/payslip",
      dedupeKey: `trigger:payslip:${payslip.period}`,
      effort: 0.3,
    });
  }

  // Expected statutory deposit that did not arrive.
  const deposited = new Set(
    (ctx.deposits ?? []).map((deposit) => `${deposit.catalogId}:${deposit.date.slice(0, 7)}`),
  );
  for (const entitlement of ctx.entitlements ?? []) {
    if (!DEPOSIT_CATALOGS.has(entitlement.catalogId)) continue;
    if (!["looks_eligible", "likely", "already_receiving"].includes(entitlement.status)) continue;
    const month = ctx.asOf.slice(0, 7);
    if (deposited.has(`${entitlement.catalogId}:${month}`)) continue;
    push({
      kind: "rights",
      title: `Check the expected deposit: ${entitlement.catalogId}`,
      why: "No matching deposit was recorded this month for a benefit that looks active.",
      evidence: [safeEvidence(`entitlements:${entitlement.catalogId}`)],
      confidence: 0.6,
      nextAction:
        "Review the bank statement and the application tracker before reporting a missing payment.",
      deepLink: "/rights",
      dedupeKey: `trigger:missing_deposit:${entitlement.catalogId}:${month}`,
      effort: 0.3,
    });
  }

  // Insurance premium that matches no policy.
  for (const premium of ctx.premiums ?? []) {
    if (premium.policyId) continue;
    const key = premium.id ?? `${premium.date}:${Math.round(premium.amount * 100)}`;
    push({
      kind: "connection",
      title: "Unlinked insurance premium",
      why: "A recurring charge looks like insurance but matches no policy on file.",
      evidence: [safeEvidence(`premium:${key}`)],
      confidence: 0.55,
      nextAction: "Link the charge to a policy or mark it as not insurance.",
      deepLink: "/insurance",
      dedupeKey: `trigger:unlinked_premium:${key}`,
      effort: 0.4,
    });
  }

  for (const policy of ctx.policies ?? []) {
    const type = policy.type ?? policy.kind ?? "";
    if (policy.renewalDate) {
      const days = daysBetween(ctx.asOf, policy.renewalDate.slice(0, 10));
      if (days !== null && days >= 0 && days <= 30) {
        push({
          kind: "deadline",
          title: `Policy renewal in ${days} day(s): ${type || policy.id}`,
          why: "The policy renewal date is within 30 days.",
          evidence: [safeEvidence(`policy:${policy.id}`)],
          confidence: 0.85,
          nextAction: "Review cover, exclusions and price before the renewal date.",
          deepLink: "/insurance",
          dedupeKey: `trigger:renewal:${policy.id}:${policy.renewalDate.slice(0, 10)}`,
          dueDate: policy.renewalDate.slice(0, 10),
          effort: 0.3,
        });
      }
    }
    if (LIFE_TYPES.has(type) && !policy.beneficiary) {
      push({
        kind: "protection",
        title: `Check the beneficiary for ${type}`,
        why: "A life policy has no beneficiary recorded.",
        evidence: [safeEvidence(`policy:${policy.id}`)],
        confidence: 0.65,
        nextAction: "Review and record the beneficiary with the insurer.",
        deepLink: "/insurance",
        dedupeKey: `trigger:beneficiary:${policy.id}`,
        effort: 0.3,
      });
    }
  }

  // Reserve period not reconciled recently.
  if (ctx.reserve && ctx.reserve.days > 0) {
    const age = ctx.reserve.lastReportedAt
      ? daysBetween(ctx.reserve.lastReportedAt.slice(0, 10), ctx.asOf)
      : null;
    if (age === null || age > 30) {
      push({
        kind: "rights",
        title: "Reconcile reserve pay",
        why: "Reserve days were recorded but no reconciliation was reported in the last 30 days.",
        evidence: [safeEvidence("reserve.days")],
        confidence: 0.7,
        nextAction:
          "Open the reserve calculator and compare days with the payment and employer top-up.",
        deepLink: "/calculators/reserve",
        dedupeKey: `trigger:reserve:${ctx.asOf.slice(0, 7)}`,
        effort: 0.3,
      });
    }
  }

  // High pension fee compared with a benchmark.
  for (const fee of ctx.fees ?? []) {
    const gap = fee.currentFeePct - fee.benchmarkFeePct;
    if (gap < 0.3) continue;
    push({
      kind: "pension",
      title: `High management fee: ${fee.wrapper}`,
      why: `The current fee (${fee.currentFeePct}%) is ${gap.toFixed(2)} points above the comparison fee (${fee.benchmarkFeePct}%).`,
      evidence: [safeEvidence(`pension_fee:${fee.wrapper}`)],
      confidence: 0.7,
      nextAction:
        "Open the pension comparison and review the fee-impact projection with its assumptions.",
      deepLink: "/pension/compare",
      dedupeKey: `trigger:fee:${fee.wrapper}:${ctx.asOf.slice(0, 7)}`,
      effort: 0.35,
    });
  }

  // Open sync conflicts need review.
  for (const conflict of ctx.conflicts ?? []) {
    if (conflict.status !== "open") continue;
    push({
      kind: "sync",
      title: `Review sync conflict: ${conflict.kind}`,
      why: "A restatement or cross-source difference is waiting for review before it changes the ledger.",
      evidence: [safeEvidence(`sync_conflict:${conflict.id}`)],
      confidence: 0.8,
      nextAction: "Open the review queue and choose update, skip or undo.",
      deepLink: "/connections",
      dedupeKey: `trigger:conflict:${conflict.id}`,
      effort: 0.3,
    });
  }

  // Idempotent output: unique dedupe keys only.
  const seen = new Set<string>();
  return out.filter((item) => {
    const key = item.dedupeKey ?? `${item.kind}:${item.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** True when every recommendation carries complete, non-sensitive evidence. */
export function triggersAreSafe(recommendations: Recommendation[]): boolean {
  return recommendations.every(
    (item) =>
      item.evidence.length > 0 &&
      item.evidence.every(
        (entry) => !SENSITIVE_KEY.test(entry.factKey ?? "") && !SENSITIVE_KEY.test(entry.label),
      ) &&
      item.source.length > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.asOf),
  );
}
