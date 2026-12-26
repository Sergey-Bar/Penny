import "server-only";

import type { SqlClient } from "@penny/db";
import { createFinanceMember, listFinanceMembers } from "@penny/db";
import { parseHousehold, type Household, type MemberRole } from "@penny/core/household";
import { saveMemberFact } from "./service";

const RELATIONSHIP_BY_ROLE: Record<MemberRole, string> = {
  me: "self",
  partner: "partner",
  child: "child",
  roommate: "roommate",
  exPartner: "ex_partner",
  parent: "parent",
  sibling: "sibling",
};

const HOUSEHOLD_KIND: Record<string, string> = {
  single: "single",
  couple: "couple",
  single_parent: "single_parent",
  family: "married",
  multigen: "multigenerational",
  roommates: "roommates",
};

const TRANSITION: Record<string, string> = {
  married: "together",
  commonLaw: "together",
  single: "together",
  divorced: "divorced",
  widowed: "widowed",
};

const INCOME_KIND: Record<string, string> = {
  salaried: "salaried",
  freelancer: "self_employed",
  mixed: "mixed",
  pension: "pension",
  allowance: "allowance",
  irregular: "irregular",
  none: "none",
};

const EVENT_TYPE: Record<string, string> = {
  birth: "birth",
  firstJob: "first_job",
  armyRelease: "army_release",
  movedIn: "home_purchase",
  wedding: "together",
  homePurchase: "home_purchase",
  newChild: "new_parent",
  jobLoss: "job_loss",
  startedBusiness: "first_job",
  divorce: "divorce",
  illness: "disability",
  caringParent: "caregiving",
  retirement: "retirement",
  loss: "bereavement",
};

export interface LegacyHouseholdMigrationResult {
  membersCreated: number;
  membersMatched: number;
  factsStored: number;
  memberIds: number[];
  household: Household;
}

/**
 * One-way migration of the legacy household JSON settings into the member fact graph. Stable IDs are
 * matched by name and relationship, so running it twice is safe and reproduces no duplicates.
 * National IDs, ages beyond the birth year and free-text facts are never inferred.
 */
export async function migrateLegacyHousehold(
  client: SqlClient,
  workspaceId: string,
  legacy: unknown,
): Promise<LegacyHouseholdMigrationResult> {
  const household = parseHousehold(legacy);
  const existing = await listFinanceMembers(client, workspaceId);
  const memberIds: number[] = [];
  let membersCreated = 0;
  let membersMatched = 0;
  let factsStored = 0;

  for (const legacyMember of household.members) {
    const relationship = RELATIONSHIP_BY_ROLE[legacyMember.role] ?? "other";
    const name = legacyMember.name.trim().slice(0, 80) || "Member";
    let match = existing.find(
      (row) =>
        row.name.trim().toLowerCase() === name.toLowerCase() && row.relationship === relationship,
    );
    if (!match) {
      match = await createFinanceMember(client, workspaceId, {
        name,
        relationship,
        source: "legacy_household",
        visibility: "shared",
        metadata: { legacyId: legacyMember.id },
      });
      existing.push(match);
      membersCreated += 1;
    } else {
      membersMatched += 1;
    }
    memberIds.push(match.id);

    if (
      typeof legacyMember.birthYear === "number" &&
      legacyMember.birthYear >= 1900 &&
      legacyMember.birthYear <= 2100
    ) {
      await saveMemberFact(client, workspaceId, {
        memberId: match.id,
        key: "birth_year",
        value: legacyMember.birthYear,
        source: "legacy_household",
      });
      factsStored += 1;
    }
    await saveMemberFact(client, workspaceId, {
      memberId: match.id,
      key: "legacy_role",
      value: legacyMember.role,
      source: "legacy_household",
    });
    factsStored += 1;
  }

  const anchor =
    existing.find((row) => memberIds.includes(row.id) && row.relationship === "self") ??
    existing.find((row) => memberIds.includes(row.id));
  if (anchor) {
    const facts: [string, string | number | boolean | string[] | null][] = [];
    if (household.structure)
      facts.push(["household.kind", HOUSEHOLD_KIND[household.structure] ?? "single"]);
    if (household.relationshipStatus)
      facts.push(["household.transition", TRANSITION[household.relationshipStatus] ?? "together"]);
    if (household.incomeShape)
      facts.push(["income.kind", INCOME_KIND[household.incomeShape] ?? "none"]);
    if (household.moneyStyle) facts.push(["household.money_style", household.moneyStyle]);
    if (household.aliyahDate) facts.push(["aliyah.date", household.aliyahDate]);
    if (household.gentleMode) facts.push(["household.gentle_mode", true]);
    if (household.events.length > 0) {
      facts.push([
        "events.type",
        [...new Set(household.events.map((event) => EVENT_TYPE[event.type] ?? event.type))],
      ]);
    }
    for (const [key, value] of facts) {
      if (value === null) continue;
      await saveMemberFact(client, workspaceId, {
        memberId: anchor.id,
        key,
        value,
        source: "legacy_household",
      });
      factsStored += 1;
    }
  }

  return { membersCreated, membersMatched, factsStored, memberIds, household };
}
