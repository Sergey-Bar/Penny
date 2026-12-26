import "server-only";

import {
  compareFunds,
  derivePlaybooksForMember,
  evaluateMemberRights,
  feeImpact,
  homeTopActions,
  isForbiddenFactKey,
  isSensitiveFactKey,
  prioritizeRecommendations,
  redactFactsForLog,
  assessProtection,
  buildRecommendation,
  validateFact,
  visibleFactsFor,
  type FactGrant,
  type FactValue,
  type FeeImpactInput,
  type FundInput,
  type HouseholdEventType,
  type MemberProfile,
  type PensionComparisonRow,
  type PensionFitAnswers,
  type Playbook,
  type PolicyInput,
  type ProtectionReport,
  type Recommendation,
  type Visibility,
} from "@penny/core/finance360";
import {
  listFinanceMembers,
  listInsurancePolicies,
  listMemberFactGrants,
  listMemberFacts,
  replaceMemberEntitlements,
  upsertMemberFact,
  upsertRecommendations,
  type EntitlementRow,
  type EntitlementUpsert,
  type FinanceMember,
  type MemberFactRow,
  type RecommendationUpsert,
  listPensionSnapshots,
  type PensionSnapshotRow,
} from "@penny/db";
import type { SqlClient } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { israelToday } from "@/lib/dates";
import { decryptSecret, encryptSecret } from "@/server/v3/crypto";

function toGrant(row: {
  granteeRole: string;
  factKey: string | null;
  access: "full" | "summary";
}): FactGrant {
  return {
    granteeRole: row.granteeRole as FactGrant["granteeRole"],
    factKey: row.factKey,
    access: row.access,
  };
}

/** Decrypts a stored fact value; sensitive facts are encrypted with the v3 data key. */
export function decodeFactValue(fact: MemberFactRow): FactValue {
  if (!fact.sensitive) return fact.value as FactValue;
  if (!fact.encrypted) return null;
  try {
    const plaintext = decryptSecret({
      encrypted: fact.encrypted.value,
      iv: fact.encrypted.iv,
      authTag: fact.encrypted.authTag,
    });
    return JSON.parse(plaintext) as FactValue;
  } catch {
    throw new ApiError("A sensitive fact could not be decrypted", 500, "fact_decryption_failed");
  }
}

async function decodedFactsForMember(
  client: SqlClient,
  workspaceId: string,
  memberId: number,
): Promise<Record<string, FactValue>> {
  const rows = await listMemberFacts(client, workspaceId, memberId);
  const facts: Record<string, FactValue> = {};
  for (const row of rows) facts[row.factKey] = decodeFactValue(row);
  return facts;
}

function eventsFromFacts(facts: Record<string, FactValue>): HouseholdEventType[] {
  const raw = facts["events.type"];
  if (Array.isArray(raw))
    return raw.filter(
      (value): value is HouseholdEventType => typeof value === "string",
    ) as HouseholdEventType[];
  if (typeof raw === "string") return [raw as HouseholdEventType];
  return [];
}

async function coreMember(
  client: SqlClient,
  workspaceId: string,
  member: FinanceMember,
): Promise<{ member: MemberProfile; facts: Record<string, FactValue>; grants: FactGrant[] }> {
  const facts = await decodedFactsForMember(client, workspaceId, member.id);
  const grants = (await listMemberFactGrants(client, workspaceId, member.id)).map(toGrant);
  const profile: MemberProfile = {
    id: String(member.id),
    name: member.name,
    relationship: member.relationship,
    birthDate: member.birthDate,
    visibility: member.visibility as Visibility,
    facts,
    grants,
  };
  return { member: profile, facts, grants };
}

export interface MemberWithFacts {
  member: FinanceMember;
  facts: Record<string, FactValue>;
  grants: FactGrant[];
  playbooks: Playbook[];
}

export async function listMembersWithFacts(
  client: SqlClient,
  workspaceId: string,
  options: {
    viewerRole?: "self" | "partner" | "caregiver" | "advisor" | "viewer";
    memberId?: number;
  } = {},
): Promise<MemberWithFacts[]> {
  const members = await listFinanceMembers(client, workspaceId);
  const selected =
    options.memberId === undefined ? members : members.filter((m) => m.id === options.memberId);
  const out: MemberWithFacts[] = [];
  for (const member of selected) {
    const { member: profile, facts, grants } = await coreMember(client, workspaceId, member);
    const role = options.viewerRole ?? "self";
    const visible = role === "self" ? facts : visibleFactsFor(profile, { role }, grants);
    out.push({
      member,
      facts: visible,
      grants,
      playbooks: derivePlaybooksForMember(profile, {
        events: eventsFromFacts(profile.facts ?? {}),
      }),
    });
  }
  return out;
}

export interface SaveFactInput {
  memberId: number;
  key: string;
  value: unknown;
  source?: string;
  confidence?: number;
  sensitive?: boolean;
}

function inferFactType(
  value: unknown,
): "string" | "number" | "boolean" | "date" | "json" | "string_list" {
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (Array.isArray(value)) return "string_list";
  if (value && typeof value === "object") return "json";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
  return "string";
}

/**
 * Validates and stores one fact. Forbidden categories (national ID, medical records, bank
 * credentials) are refused; sensitive categories are encrypted before storage and never logged.
 * The plaintext value is never returned for a sensitive fact.
 */
export async function saveMemberFact(
  client: SqlClient,
  workspaceId: string,
  input: SaveFactInput,
): Promise<MemberFactRow> {
  if (isForbiddenFactKey(input.key)) {
    throw new ApiError(
      "This fact category is never stored in the fact graph",
      400,
      "forbidden_fact",
    );
  }
  const validation = validateFact({ key: input.key, value: input.value as FactValue });
  if (!validation.ok) {
    throw new ApiError(validation.errors.join("; "), 400, "validation_failed", undefined, {
      fields: { key: validation.errors[0] ?? "fact" },
    });
  }
  const valueType = inferFactType(input.value);
  const sensitive =
    input.sensitive === true || isSensitiveFactKey(input.key) || validation.sensitive;
  if (sensitive) {
    const encrypted = encryptSecret(JSON.stringify(input.value ?? null));
    const stored = await upsertMemberFact(client, workspaceId, input.memberId, {
      factKey: input.key,
      valueType,
      sensitive: true,
      encrypted: {
        value: encrypted.encrypted,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
      },
      source: input.source,
      confidence: input.confidence,
    });
    return { ...stored, value: null, encrypted: null };
  }
  const stored = await upsertMemberFact(client, workspaceId, input.memberId, {
    factKey: input.key,
    valueType,
    value: input.value,
    sensitive: false,
    source: input.source,
    confidence: input.confidence,
  });
  return { ...stored, encrypted: null };
}

export interface RightsSummary {
  memberId: number;
  memberName: string;
  items: EntitlementRow[];
}

function upsertFromEvaluation(
  result: ReturnType<typeof evaluateMemberRights>[number],
  facts: Record<string, FactValue>,
): EntitlementUpsert {
  return {
    catalogId: result.catalogId,
    status: result.status,
    confidence: result.confidence,
    estimateMin: result.estimate.min,
    estimateMax: result.estimate.max,
    estimateNote: result.estimate.note,
    missingFacts: result.missingFacts,
    factsSnapshot: redactFactsForLog(facts),
    deadline: result.deadline ?? null,
    documents: result.documents,
    officialLink: result.officialLink ?? null,
    source: result.source,
    checkedDate: result.checkedDate,
    year: result.year,
  };
}

/**
 * Evaluates the rights catalog for every member (or one member) from the stored fact graph. With
 * `persist` the result is replaced in `entitlements` (upsert + prune) and audited.
 */
export async function evaluateWorkspaceRights(
  client: SqlClient,
  workspaceId: string,
  options: { memberId?: number; persist?: boolean } = {},
): Promise<RightsSummary[]> {
  const members = await listFinanceMembers(client, workspaceId);
  const selected =
    options.memberId === undefined ? members : members.filter((m) => m.id === options.memberId);
  const out: RightsSummary[] = [];
  for (const member of selected) {
    const { member: profile, facts } = await coreMember(client, workspaceId, member);
    const results = evaluateMemberRights(profile, { events: eventsFromFacts(facts) });
    if (options.persist !== false) {
      const rows = await replaceMemberEntitlements(
        client,
        workspaceId,
        member.id,
        results.map((result) => upsertFromEvaluation(result, facts)),
      );
      out.push({ memberId: member.id, memberName: member.name, items: rows });
    } else {
      // A pure preview does not need database rows; map to the same shape with synthetic ids.
      const items = results.map((result, index) => ({
        id: index,
        memberId: member.id,
        catalogId: result.catalogId,
        status: result.status,
        confidence: result.confidence,
        estimateMin: result.estimate.min,
        estimateMax: result.estimate.max,
        estimateNote: result.estimate.note,
        missingFacts: result.missingFacts,
        factsSnapshot: redactFactsForLog(facts),
        deadline: result.deadline ?? null,
        documents: result.documents,
        officialLink: result.officialLink ?? null,
        source: result.source,
        checkedDate: result.checkedDate,
        year: result.year,
        lastEvaluatedAt: new Date().toISOString(),
      })) as EntitlementRow[];
      out.push({ memberId: member.id, memberName: member.name, items });
    }
  }
  return out;
}

export async function protectionForWorkspace(
  client: SqlClient,
  workspaceId: string,
  options: { memberId?: number; householdIncomeMonthly?: number; liquidSavings?: number } = {},
): Promise<{
  report: ProtectionReport;
  members: FinanceMember[];
}> {
  const allMembers = await listFinanceMembers(client, workspaceId);
  const members =
    options.memberId === undefined
      ? allMembers
      : allMembers.filter((m) => m.id === options.memberId);
  const profiles: MemberProfile[] = [];
  for (const member of members) {
    const { member: profile } = await coreMember(client, workspaceId, member);
    profiles.push(profile);
  }
  const policies = await listInsurancePolicies(client, workspaceId);
  const memberByName = new Map(
    members.map((member) => [member.name.trim().toLowerCase(), String(member.id)]),
  );
  const policyInputs: PolicyInput[] = policies.map((policy) => ({
    id: String(policy.id),
    kind: policy.kind,
    name: policy.name,
    insuredMemberId: policy.insured
      ? (memberByName.get(policy.insured.trim().toLowerCase()) ?? null)
      : null,
    premiumMonthly: policy.monthlyPremium,
    sumInsured: policy.coverage,
    deductible: policy.deductible,
    beneficiary: policy.beneficiary,
    renewalDate: policy.endDate ?? null,
    archived: policy.archived,
  }));
  const report = assessProtection({
    members: profiles,
    policies: policyInputs,
    householdIncomeMonthly: options.householdIncomeMonthly ?? null,
    liquidSavings: options.liquidSavings ?? null,
  });
  return { report, members };
}

export interface PensionComparisonResponse {
  licensed: boolean;
  linkOnly: boolean;
  mygemelUrl: string;
  rows: PensionComparisonRow[];
  excluded: { id: string; reasonKey: string }[];
}

function fundInputFromSnapshots(rows: PensionSnapshotRow[]): FundInput[] {
  const byFund = new Map<string, FundInput>();
  for (const row of rows) {
    const key = `${row.fundId}|${row.track}|${row.wrapper}`;
    const existing =
      byFund.get(key) ??
      ({
        id: row.fundId,
        manager: row.manager,
        wrapper: row.wrapper,
        track: row.track,
        trackFamily: row.trackFamily,
        returns: {},
        feeStructure: row.feeStructure as FundInput["feeStructure"],
        sharpe: row.sharpe,
        aum: row.aum,
        risk: row.risk,
        liquidity: row.liquidity,
        taxEvent: row.taxEvent,
        source: row.source,
        period: row.asOf,
        attribution: row.attribution,
        asOf: row.asOf,
        licence: row.licenceReference,
      } as FundInput);
    const period = String(row.periodMonths) as "1" | "12" | "36" | "60";
    existing.returns = {
      ...(existing.returns ?? {}),
      [period]: row.returnNet ?? row.returnGross ?? null,
    };
    byFund.set(key, existing);
  }
  return [...byFund.values()];
}

/** Compares funds from dated, licensed snapshots when present; otherwise returns a link-only result. */
export async function comparePension(
  client: SqlClient,
  workspaceId: string,
  answers: PensionFitAnswers,
): Promise<PensionComparisonResponse> {
  const snapshots = await listPensionSnapshots(client, workspaceId).catch(() => []);
  const licensed = snapshots.length > 0 && snapshots.every((row) => Boolean(row.licenceReference));
  const funds = licensed ? fundInputFromSnapshots(snapshots) : [];
  const result = compareFunds(funds, answers, { licensed });
  return {
    licensed,
    linkOnly: !licensed,
    mygemelUrl: "https://www.mygemel.net/",
    rows: result.rows,
    excluded: result.excluded,
  };
}

export function fitSummary(answers: PensionFitAnswers) {
  const constraints: string[] = [];
  if (answers.wrapper) constraints.push("wrapper");
  if (answers.kosher === true) constraints.push("kosher");
  if (answers.sharia === true) constraints.push("sharia");
  if (answers.insuranceComponent === true) constraints.push("insurance");
  if (answers.riskCapacity) constraints.push("risk");
  if (answers.liquidityNeed) constraints.push("liquidity");
  if (answers.horizonYears != null) constraints.push("horizon");
  return {
    answers,
    constraints,
    objective: answers.objective ?? null,
    note: "Ordering follows the chosen objective only; compensation is never an input.",
  };
}

export function feeImpactForWorkspace(input: FeeImpactInput) {
  return feeImpact(input);
}

// ---- Recommendations ----------------------------------------------------------------------

function recommendationInputsForWorkspace(
  members: {
    member: FinanceMember;
    facts: Record<string, FactValue>;
    rights: ReturnType<typeof evaluateMemberRights>;
    playbooks: Playbook[];
  }[],
  protection: ProtectionReport,
  today: string,
): Recommendation[] {
  const out: Recommendation[] = [];
  for (const row of members) {
    const memberId = row.member.id;
    const missingCount = new Map<string, number>();
    for (const right of row.rights) {
      if (right.status === "not_applicable" || right.status === "already_receiving") continue;
      if (right.status === "needs_facts") {
        for (const fact of right.missingFacts)
          missingCount.set(fact, (missingCount.get(fact) ?? 0) + 1);
        continue;
      }
      if (
        right.status !== "looks_eligible" &&
        right.status !== "likely" &&
        right.status !== "check_with_authority"
      )
        continue;
      const evidence = right.factsUsed.length
        ? right.factsUsed.map((fact) => ({
            kind: "fact" as const,
            label: fact.label,
            value: fact.value ?? null,
            factKey: fact.factKey,
            source: right.source,
            asOf: right.checkedDate,
          }))
        : [
            {
              kind: "rule" as const,
              label: right.catalogId,
              source: right.source,
              asOf: right.checkedDate,
            },
          ];
      const estimate =
        right.estimate.min !== null || right.estimate.max !== null
          ? { min: right.estimate.min, max: right.estimate.max, note: right.estimate.note }
          : null;
      out.push(
        buildRecommendation(
          {
            kind: "rights",
            title: `Review ${right.title.en}`,
            why: right.why.en,
            evidence,
            missingFacts: right.missingFacts,
            estimate,
            confidence: right.confidence,
            nextAction: "Open the rights page to review the facts and the official link.",
            deepLink: "/rights",
            source: right.source,
            asOf: today,
            memberId: String(memberId),
            dedupeKey: `rights:${memberId}:${right.catalogId}`,
            effort: 0.3,
          },
          today,
        ),
      );
    }
    for (const [fact, unlocks] of [...missingCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)) {
      out.push(
        buildRecommendation(
          {
            kind: "missing_fact",
            title: `Add the missing fact: ${fact}`,
            why: `${unlocks} right check(s) cannot be answered without this fact.`,
            evidence: [
              { kind: "fact" as const, label: fact, factKey: fact, source: row.member.source },
            ],
            missingFacts: [fact],
            estimate: null,
            confidence: 0.9,
            nextAction:
              "Open the household profile and add the missing fact (unknown is also an answer).",
            deepLink: "/household",
            source: "household_fact_graph",
            asOf: today,
            memberId: String(memberId),
            dedupeKey: `missing_fact:${memberId}:${fact}`,
            effort: 0.2,
          },
          today,
        ),
      );
    }
    const assessments = protection.members[String(memberId)] ?? [];
    for (const assessment of assessments) {
      if (assessment.status !== "likely_gap" && assessment.status !== "overlap") continue;
      out.push(
        buildRecommendation(
          {
            kind: "protection",
            title:
              assessment.status === "overlap"
                ? `Review overlapping cover: ${assessment.title.en}`
                : `Review possible gap: ${assessment.title.en}`,
            why: [...assessment.assumptions.map((line) => line.en), assessment.nextStep.en]
              .filter(Boolean)
              .join(" "),
            evidence: [
              {
                kind: "policy" as const,
                label: assessment.type,
                ref: assessment.matchingPolicies.join(","),
              },
              ...assessment.stateCoverApplied.map((line) => ({
                kind: "source" as const,
                label: line.en,
              })),
            ],
            missingFacts: [],
            estimate: null,
            confidence: assessment.status === "overlap" ? 0.75 : 0.6,
            nextAction: "Open Insurance 360 to review the state-first coverage result.",
            deepLink: "/insurance",
            source: "insurance_manifest_2026",
            asOf: today,
            memberId: String(memberId),
            dedupeKey: `protection:${memberId}:${assessment.type}:${assessment.status}`,
            effort: 0.4,
          },
          today,
        ),
      );
    }
    for (const playbook of row.playbooks) {
      if (!playbook.gentle) continue;
      out.push(
        buildRecommendation(
          {
            kind: "safety",
            title: `Gentle mode: ${playbook.title.en}`,
            why: playbook.summary.en,
            evidence: [
              {
                kind: "fact" as const,
                label: playbook.reasons.join(", "),
                source: "life_playbook",
              },
            ],
            missingFacts: [],
            estimate: null,
            confidence: 0.8,
            nextAction: "Open the life playbook and start with safety, cash and documents.",
            deepLink: "/life",
            source: "persona_manifest_2026",
            asOf: today,
            memberId: String(memberId),
            dedupeKey: `playbook:${memberId}:${playbook.id}`,
            effort: 0.3,
          },
          today,
        ),
      );
    }
  }
  return out;
}

export async function recommendationsForWorkspace(
  client: SqlClient,
  workspaceId: string,
  options: { persist?: boolean; today?: string } = {},
): Promise<Recommendation[]> {
  const today = options.today ?? israelToday();
  const members = await listFinanceMembers(client, workspaceId);
  const prepared: {
    member: FinanceMember;
    facts: Record<string, FactValue>;
    rights: ReturnType<typeof evaluateMemberRights>;
    playbooks: Playbook[];
  }[] = [];
  for (const member of members) {
    const { member: profile, facts } = await coreMember(client, workspaceId, member);
    prepared.push({
      member,
      facts,
      rights: evaluateMemberRights(profile, { events: eventsFromFacts(facts) }),
      playbooks: derivePlaybooksForMember(profile, { events: eventsFromFacts(facts) }),
    });
  }
  const { report } = await protectionForWorkspace(client, workspaceId);
  const recommendations = prioritizeRecommendations(
    recommendationInputsForWorkspace(prepared, report, today),
    today,
  );
  if (options.persist === true) {
    const upserts: RecommendationUpsert[] = recommendations.map((item) => ({
      memberId: item.memberId ? Number(item.memberId) : null,
      kind: item.kind,
      title: item.title,
      why: item.why,
      evidence: item.evidence,
      missingFacts: item.missingFacts,
      estimateMin: item.estimate?.min ?? null,
      estimateMax: item.estimate?.max ?? null,
      estimateLabel: item.estimate?.note ?? null,
      confidence: item.confidence,
      nextAction: item.nextAction,
      deepLink: item.deepLink,
      source: item.source,
      asOf: item.asOf,
      expiresAt: item.expiresAt,
      priority: item.priority,
      dueDate: item.dueDate ?? null,
      dedupeKey: item.dedupeKey ?? `${item.kind}:${item.deepLink}:${item.title}`,
    }));
    await upsertRecommendations(client, workspaceId, upserts);
  }
  return recommendations;
}

export function topActions(recommendations: Recommendation[], today?: string): Recommendation[] {
  return homeTopActions(recommendations, today);
}
