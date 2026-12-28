// Household 360 storage: members, facts, grants, entitlements, applications, policy terms, claims,
// pension snapshots and recommendations. Every table is workspace-scoped through withWorkspace
// (RLS) and mutations write audit rows. Sensitive fact plaintext never leaves the server layer;
// the repository stores and returns the encrypted envelope for the service to decrypt.

import { withWorkspace, type SqlClient } from "../client";
import type { SqlValue } from "../runtime/types";

export type Finance360ErrorCode = "invalid" | "not-found";

export class Finance360Error extends Error {
  constructor(
    readonly code: Finance360ErrorCode,
    message?: string,
  ) {
    super(message ?? (code === "not-found" ? "Not found" : "Invalid Finance 360 request"));
    this.name = "Finance360Error";
  }
}

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);
const ISO = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function nullableText(value: unknown, max: number): string | null {
  const text = clean(value, max);
  return text || null;
}

// ---- Members ------------------------------------------------------------------------------

const MEMBER_RELATIONSHIPS = [
  "self",
  "partner",
  "spouse",
  "ex_partner",
  "child",
  "dependant",
  "parent",
  "sibling",
  "roommate",
  "caregiver",
  "other",
] as const;
const VISIBILITIES = ["private", "shared", "summary", "caregiver"] as const;
const FACT_TYPES = ["string", "number", "boolean", "date", "enum", "json", "string_list"] as const;
export type FactValueType = (typeof FACT_TYPES)[number];

export interface FinanceMember {
  id: number;
  workspaceId: number;
  profileId: number | null;
  name: string;
  relationship: string;
  birthDate: string | null;
  visibility: string;
  source: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface FinanceMemberRow {
  id: string;
  workspaceId: string;
  profileId: string | null;
  name: string;
  relationship: string;
  birthDate: string | null;
  visibility: string;
  source: string;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
}

const MEMBER_SELECT = `SELECT id::text AS id, workspace_id::text AS "workspaceId", profile_id::text AS "profileId",
  name, relationship, to_char(birth_date, 'YYYY-MM-DD') AS "birthDate", visibility, source,
  metadata_json AS metadata, ${ISO("created_at")} AS "createdAt", ${ISO("updated_at")} AS "updatedAt"
  FROM household_members`;

function memberOf(row: FinanceMemberRow): FinanceMember {
  return {
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    profileId: row.profileId === null ? null : toNumber(row.profileId),
    name: row.name,
    relationship: row.relationship,
    birthDate: row.birthDate,
    visibility: row.visibility,
    source: row.source,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listFinanceMembers(
  client: SqlClient,
  workspaceId: string,
): Promise<FinanceMember[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 ORDER BY id`,
      [workspaceId],
    );
    return rows.map(memberOf);
  });
}

export async function getFinanceMember(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<FinanceMember | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? memberOf(row) : null;
  });
}

export interface CreateMemberInput {
  name: string;
  relationship?: string;
  profileId?: number | null;
  birthDate?: string | null;
  visibility?: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function createFinanceMember(
  client: SqlClient,
  workspaceId: string,
  input: CreateMemberInput,
): Promise<FinanceMember> {
  const name = clean(input.name, 80);
  if (!name) throw new Finance360Error("invalid", "Member name is required");
  const relationship = input.relationship ?? "self";
  if (!(MEMBER_RELATIONSHIPS as readonly string[]).includes(relationship)) {
    throw new Finance360Error("invalid", "relationship is invalid");
  }
  const visibility = input.visibility ?? "shared";
  if (!(VISIBILITIES as readonly string[]).includes(visibility)) {
    throw new Finance360Error("invalid", "visibility is invalid");
  }
  const birthDate = input.birthDate ?? null;
  if (birthDate !== null && !DATE_RE.test(birthDate)) {
    throw new Finance360Error("invalid", "birthDate must be YYYY-MM-DD");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    if (input.profileId != null) {
      const profile = await tx.get<{ id: string }>(
        `SELECT id::text AS id FROM profiles WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, input.profileId],
      );
      if (!profile) throw new Finance360Error("not-found", "Profile not found");
    }
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO household_members
         (workspace_id, profile_id, name, relationship, birth_date, visibility, source, metadata_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.profileId ?? null,
        name,
        relationship,
        birthDate,
        visibility,
        clean(input.source, 40) || "manual",
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    const row = await tx.get<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted!.id],
    );
    const member = memberOf(row!);
    await audit(tx, workspaceId, "member.create", "household_members", member.id, null, member);
    return member;
  });
}

export interface UpdateMemberInput {
  name?: string;
  relationship?: string;
  birthDate?: string | null;
  visibility?: string;
  metadata?: Record<string, unknown>;
}

export async function updateFinanceMember(
  client: SqlClient,
  workspaceId: string,
  id: number,
  patch: UpdateMemberInput,
): Promise<FinanceMember | null> {
  if (patch.name !== undefined && !clean(patch.name, 80)) {
    throw new Finance360Error("invalid", "Member name is required");
  }
  if (
    patch.relationship !== undefined &&
    !(MEMBER_RELATIONSHIPS as readonly string[]).includes(patch.relationship)
  ) {
    throw new Finance360Error("invalid", "relationship is invalid");
  }
  if (
    patch.visibility !== undefined &&
    !(VISIBILITIES as readonly string[]).includes(patch.visibility)
  ) {
    throw new Finance360Error("invalid", "visibility is invalid");
  }
  if (patch.birthDate !== undefined && patch.birthDate !== null && !DATE_RE.test(patch.birthDate)) {
    throw new Finance360Error("invalid", "birthDate must be YYYY-MM-DD");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const beforeRow = await tx.get<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
      [workspaceId, id],
    );
    if (!beforeRow) return null;
    const sets: string[] = [];
    const values: SqlValue[] = [];
    const push = (column: string, value: SqlValue) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };
    if (patch.name !== undefined) push("name", clean(patch.name, 80));
    if (patch.relationship !== undefined) push("relationship", patch.relationship);
    if (patch.birthDate !== undefined) push("birth_date", patch.birthDate);
    if (patch.visibility !== undefined) push("visibility", patch.visibility);
    if (patch.metadata !== undefined) push("metadata_json", JSON.stringify(patch.metadata));
    if (sets.length === 0) return memberOf(beforeRow);
    sets.push("updated_at = now()");
    values.push(workspaceId, id);
    await tx.query(
      `UPDATE household_members SET ${sets.join(", ")} WHERE workspace_id = $${values.length - 1} AND id = $${values.length}`,
      values,
    );
    const row = await tx.get<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = memberOf(row!);
    await audit(
      tx,
      workspaceId,
      "member.update",
      "household_members",
      id,
      memberOf(beforeRow),
      after,
    );
    return after;
  });
}

export async function deleteFinanceMember(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<FinanceMemberRow>(
      `${MEMBER_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return false;
    await tx.query(`DELETE FROM household_members WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "member.delete", "household_members", id, memberOf(row), null);
    return true;
  });
}

// ---- Facts and grants ---------------------------------------------------------------------

export interface MemberFactRow {
  id: number;
  memberId: number;
  factKey: string;
  valueType: FactValueType;
  value: string | number | boolean | null | unknown;
  sensitive: boolean;
  source: string;
  confidence: number;
  encrypted: { value: Buffer; iv: Buffer; authTag: Buffer } | null;
  updatedAt: string;
}

interface MemberFactDbRow {
  id: string;
  memberId: string;
  factKey: string;
  valueType: FactValueType;
  valueText: string | null;
  valueNumber: string | null;
  valueBoolean: boolean | null;
  valueDate: string | null;
  valueJson: unknown;
  sensitive: boolean;
  source: string;
  confidence: string;
  encryptedValue: Buffer | null;
  encryptedIv: Buffer | null;
  encryptedAuthTag: Buffer | null;
  updatedAt: string;
}

const FACT_SELECT = `SELECT id::text AS id, member_id::text AS "memberId", fact_key AS "factKey",
  value_type AS "valueType", value_text AS "valueText", value_number::text AS "valueNumber",
  value_boolean AS "valueBoolean", to_char(value_date, 'YYYY-MM-DD') AS "valueDate",
  value_json AS "valueJson", sensitive, source, confidence::text AS confidence,
  encrypted_value AS "encryptedValue", encrypted_iv AS "encryptedIv",
  encrypted_auth_tag AS "encryptedAuthTag", ${ISO("updated_at")} AS "updatedAt"
  FROM member_facts`;

function factValueOf(row: MemberFactDbRow): MemberFactRow["value"] {
  if (row.sensitive) return null;
  switch (row.valueType) {
    case "number":
      return row.valueNumber === null ? null : toNumber(row.valueNumber);
    case "boolean":
      return row.valueBoolean;
    case "json":
      return row.valueJson ?? null;
    case "string_list":
      return Array.isArray(row.valueJson) ? row.valueJson : [];
    case "date":
      return row.valueDate;
    default:
      return row.valueText;
  }
}

function factOf(row: MemberFactDbRow): MemberFactRow {
  return {
    id: toNumber(row.id),
    memberId: toNumber(row.memberId),
    factKey: row.factKey,
    valueType: row.valueType,
    value: factValueOf(row),
    sensitive: row.sensitive,
    source: row.source,
    confidence: toNumber(row.confidence),
    encrypted:
      row.sensitive && row.encryptedValue && row.encryptedIv && row.encryptedAuthTag
        ? { value: row.encryptedValue, iv: row.encryptedIv, authTag: row.encryptedAuthTag }
        : null,
    updatedAt: row.updatedAt,
  };
}

export async function listMemberFacts(
  client: SqlClient,
  workspaceId: string,
  memberId?: number,
): Promise<MemberFactRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<MemberFactDbRow>(
      memberId === undefined
        ? `${FACT_SELECT} WHERE workspace_id = $1 ORDER BY member_id, fact_key`
        : `${FACT_SELECT} WHERE workspace_id = $1 AND member_id = $2 ORDER BY fact_key`,
      memberId === undefined ? [workspaceId] : [workspaceId, memberId],
    );
    return rows.map(factOf);
  });
}

export interface UpsertFactInput {
  factKey: string;
  valueType: FactValueType;
  value?: unknown;
  sensitive?: boolean;
  source?: string;
  confidence?: number;
  encrypted?: { value: Buffer; iv: Buffer; authTag: Buffer } | null;
}

export async function upsertMemberFact(
  client: SqlClient,
  workspaceId: string,
  memberId: number,
  input: UpsertFactInput,
): Promise<MemberFactRow> {
  const factKey = clean(input.factKey, 80);
  if (!factKey) throw new Finance360Error("invalid", "factKey is required");
  if (!(FACT_TYPES as readonly string[]).includes(input.valueType)) {
    throw new Finance360Error("invalid", "valueType is invalid");
  }
  const sensitive = input.sensitive === true;
  if (sensitive && !input.encrypted) {
    throw new Finance360Error("invalid", "sensitive facts must be provided encrypted");
  }
  let valueText: string | null = null;
  let valueNumber: number | null = null;
  let valueBoolean: boolean | null = null;
  let valueDate: string | null = null;
  let valueJson: unknown = null;
  if (!sensitive) {
    const value = input.value;
    if (input.valueType === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Finance360Error("invalid", "number facts need a finite number");
      }
      valueNumber = value;
    } else if (input.valueType === "boolean") {
      if (typeof value !== "boolean")
        throw new Finance360Error("invalid", "boolean facts need true or false");
      valueBoolean = value;
    } else if (input.valueType === "date") {
      if (typeof value !== "string" || !DATE_RE.test(value)) {
        throw new Finance360Error("invalid", "date facts need YYYY-MM-DD");
      }
      valueDate = value;
    } else if (input.valueType === "json" || input.valueType === "string_list") {
      valueJson = Array.isArray(value) || typeof value === "object" ? value : null;
    } else {
      if (typeof value !== "string" || value.length > 500) {
        throw new Finance360Error("invalid", "text facts need a short string");
      }
      valueText = value;
    }
  }
  const confidence = input.confidence ?? 1;
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new Finance360Error("invalid", "confidence must be between 0 and 1");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const member = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM household_members WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, memberId],
    );
    if (!member) throw new Finance360Error("not-found", "Member not found");
    const before = await tx.get<MemberFactDbRow>(
      `${FACT_SELECT} WHERE workspace_id = $1 AND member_id = $2 AND fact_key = $3`,
      [workspaceId, memberId, factKey],
    );
    const encrypted = sensitive ? input.encrypted! : null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO member_facts
         (workspace_id, member_id, fact_key, value_type, value_text, value_number, value_boolean,
          value_date, value_json, encrypted_value, encrypted_iv, encrypted_auth_tag, sensitive, source, confidence)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (workspace_id, member_id, fact_key) DO UPDATE SET
         value_type = EXCLUDED.value_type, value_text = EXCLUDED.value_text,
         value_number = EXCLUDED.value_number, value_boolean = EXCLUDED.value_boolean,
         value_date = EXCLUDED.value_date, value_json = EXCLUDED.value_json,
         encrypted_value = EXCLUDED.encrypted_value, encrypted_iv = EXCLUDED.encrypted_iv,
         encrypted_auth_tag = EXCLUDED.encrypted_auth_tag, sensitive = EXCLUDED.sensitive,
         source = EXCLUDED.source, confidence = EXCLUDED.confidence, updated_at = now()
       RETURNING id::text AS id`,
      [
        workspaceId,
        memberId,
        factKey,
        input.valueType,
        valueText,
        valueNumber,
        valueBoolean,
        valueDate,
        valueJson === null ? null : JSON.stringify(valueJson),
        encrypted?.value ?? null,
        encrypted?.iv ?? null,
        encrypted?.authTag ?? null,
        sensitive,
        clean(input.source, 40) || "user",
        confidence,
      ],
    );
    const row = await tx.get<MemberFactDbRow>(
      `${FACT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted!.id],
    );
    const after = factOf(row!);
    await audit(
      tx,
      workspaceId,
      "fact.set",
      "member_facts",
      after.id,
      before ? { factKey: before.factKey, sensitive: before.sensitive } : null,
      {
        factKey: after.factKey,
        sensitive: after.sensitive,
        valueType: after.valueType,
      },
    );
    return after;
  });
}

export async function deleteMemberFact(
  client: SqlClient,
  workspaceId: string,
  memberId: number,
  factKey: string,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM member_facts WHERE workspace_id = $1 AND member_id = $2 AND fact_key = $3`,
      [workspaceId, memberId, factKey],
    );
    if (!row) return false;
    await tx.query(
      `DELETE FROM member_facts WHERE workspace_id = $1 AND member_id = $2 AND fact_key = $3`,
      [workspaceId, memberId, factKey],
    );
    await audit(
      tx,
      workspaceId,
      "fact.delete",
      "member_facts",
      row.id,
      { memberId, factKey },
      null,
    );
    return true;
  });
}

export interface FactGrantRow {
  id: number;
  memberId: number;
  factKey: string | null;
  granteeRole: string;
  access: "full" | "summary";
  createdAt: string;
}

interface FactGrantDbRow {
  id: string;
  memberId: string;
  factKey: string | null;
  granteeRole: string;
  access: "full" | "summary";
  createdAt: string;
}

const GRANT_SELECT = `SELECT id::text AS id, member_id::text AS "memberId", fact_key AS "factKey",
  grantee_role AS "granteeRole", access, ${ISO("created_at")} AS "createdAt" FROM member_fact_grants`;

const GRANTEES = ["partner", "caregiver", "advisor", "editor", "viewer"] as const;

export async function listMemberFactGrants(
  client: SqlClient,
  workspaceId: string,
  memberId?: number,
): Promise<FactGrantRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<FactGrantDbRow>(
      memberId === undefined
        ? `${GRANT_SELECT} WHERE workspace_id = $1 ORDER BY member_id, id`
        : `${GRANT_SELECT} WHERE workspace_id = $1 AND member_id = $2 ORDER BY id`,
      memberId === undefined ? [workspaceId] : [workspaceId, memberId],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      memberId: toNumber(row.memberId),
      factKey: row.factKey,
      granteeRole: row.granteeRole,
      access: row.access,
      createdAt: row.createdAt,
    }));
  });
}

export async function setMemberFactGrant(
  client: SqlClient,
  workspaceId: string,
  input: {
    memberId: number;
    factKey?: string | null;
    granteeRole: string;
    access: "full" | "summary";
  },
): Promise<FactGrantRow> {
  if (!(GRANTEES as readonly string[]).includes(input.granteeRole)) {
    throw new Finance360Error("invalid", "granteeRole is invalid");
  }
  if (input.access !== "full" && input.access !== "summary") {
    throw new Finance360Error("invalid", "access is invalid");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const member = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM household_members WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.memberId],
    );
    if (!member) throw new Finance360Error("not-found", "Member not found");
    const factKey = nullableText(input.factKey, 80);
    const existing = await tx.get<FactGrantDbRow>(
      factKey === null
        ? `${GRANT_SELECT} WHERE workspace_id = $1 AND member_id = $2 AND fact_key IS NULL AND grantee_role = $3`
        : `${GRANT_SELECT} WHERE workspace_id = $1 AND member_id = $2 AND fact_key = $3 AND grantee_role = $4`,
      factKey === null
        ? [workspaceId, input.memberId, input.granteeRole]
        : [workspaceId, input.memberId, factKey, input.granteeRole],
    );
    let id: string;
    if (existing) {
      id = existing.id;
      await tx.query(
        `UPDATE member_fact_grants SET access = $1 WHERE workspace_id = $2 AND id = $3`,
        [input.access, workspaceId, id],
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO member_fact_grants (workspace_id, member_id, fact_key, grantee_role, access)
         VALUES ($1, $2, $3, $4, $5) RETURNING id::text AS id`,
        [workspaceId, input.memberId, factKey, input.granteeRole, input.access],
      );
      id = inserted!.id;
    }
    const row = await tx.get<FactGrantDbRow>(
      `${GRANT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after: FactGrantRow = {
      id: toNumber(row!.id),
      memberId: toNumber(row!.memberId),
      factKey: row!.factKey,
      granteeRole: row!.granteeRole,
      access: row!.access,
      createdAt: row!.createdAt,
    };
    await audit(tx, workspaceId, "fact_grant.set", "member_fact_grants", after.id, null, after);
    return after;
  });
}

export async function deleteMemberFactGrant(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<FactGrantDbRow>(
      `${GRANT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return false;
    await tx.query(`DELETE FROM member_fact_grants WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "fact_grant.delete", "member_fact_grants", id, row, null);
    return true;
  });
}

// ---- Entitlements and applications --------------------------------------------------------

const ENTITLEMENT_STATUSES = [
  "looks_eligible",
  "likely",
  "needs_facts",
  "check_with_authority",
  "not_applicable",
  "already_receiving",
] as const;

export interface EntitlementRow {
  id: number;
  memberId: number;
  catalogId: string;
  status: (typeof ENTITLEMENT_STATUSES)[number];
  confidence: number;
  estimateMin: number | null;
  estimateMax: number | null;
  estimateNote: string | null;
  missingFacts: string[];
  factsSnapshot: Record<string, unknown>;
  deadline: string | null;
  documents: unknown[];
  officialLink: string | null;
  source: string | null;
  checkedDate: string | null;
  year: number | null;
  lastEvaluatedAt: string;
}

interface EntitlementDbRow {
  id: string;
  memberId: string;
  catalogId: string;
  status: EntitlementRow["status"];
  confidence: string;
  estimateMin: string | null;
  estimateMax: string | null;
  estimateNote: string | null;
  missingFacts: unknown;
  factsSnapshot: unknown;
  deadline: string | null;
  documents: unknown;
  officialLink: string | null;
  source: string | null;
  checkedDate: string | null;
  year: number | null;
  lastEvaluatedAt: string;
}

const ENTITLEMENT_SELECT = `SELECT id::text AS id, member_id::text AS "memberId", catalog_id AS "catalogId",
  status, confidence::text AS confidence, estimate_min::text AS "estimateMin",
  estimate_max::text AS "estimateMax", estimate_note AS "estimateNote",
  missing_facts_json AS "missingFacts", facts_snapshot_json AS "factsSnapshot",
  to_char(deadline, 'YYYY-MM-DD') AS deadline, documents_json AS documents,
  formal_link AS "officialLink", source, to_char(checked_date, 'YYYY-MM-DD') AS "checkedDate",
  year, ${ISO("last_evaluated_at")} AS "lastEvaluatedAt" FROM entitlements`;

function entitlementOf(row: EntitlementDbRow): EntitlementRow {
  return {
    id: toNumber(row.id),
    memberId: toNumber(row.memberId),
    catalogId: row.catalogId,
    status: row.status,
    confidence: toNumber(row.confidence),
    estimateMin: row.estimateMin === null ? null : toNumber(row.estimateMin),
    estimateMax: row.estimateMax === null ? null : toNumber(row.estimateMax),
    estimateNote: row.estimateNote,
    missingFacts: Array.isArray(row.missingFacts) ? (row.missingFacts as string[]) : [],
    factsSnapshot:
      row.factsSnapshot && typeof row.factsSnapshot === "object"
        ? (row.factsSnapshot as Record<string, unknown>)
        : {},
    deadline: row.deadline,
    documents: Array.isArray(row.documents) ? row.documents : [],
    officialLink: row.officialLink,
    source: row.source,
    checkedDate: row.checkedDate,
    year: row.year,
    lastEvaluatedAt: row.lastEvaluatedAt,
  };
}

export async function listEntitlements(
  client: SqlClient,
  workspaceId: string,
  memberId?: number,
): Promise<EntitlementRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<EntitlementDbRow>(
      memberId === undefined
        ? `${ENTITLEMENT_SELECT} WHERE workspace_id = $1 ORDER BY member_id, catalog_id`
        : `${ENTITLEMENT_SELECT} WHERE workspace_id = $1 AND member_id = $2 ORDER BY catalog_id`,
      memberId === undefined ? [workspaceId] : [workspaceId, memberId],
    );
    return rows.map(entitlementOf);
  });
}

export interface EntitlementUpsert {
  catalogId: string;
  status: EntitlementRow["status"];
  confidence: number;
  estimateMin?: number | null;
  estimateMax?: number | null;
  estimateNote?: string | null;
  missingFacts?: string[];
  factsSnapshot?: Record<string, unknown>;
  deadline?: string | null;
  documents?: unknown[];
  officialLink?: string | null;
  source?: string | null;
  checkedDate?: string | null;
  year?: number | null;
}

export async function replaceMemberEntitlements(
  client: SqlClient,
  workspaceId: string,
  memberId: number,
  items: EntitlementUpsert[],
): Promise<EntitlementRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const member = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM household_members WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, memberId],
    );
    if (!member) throw new Finance360Error("not-found", "Member not found");
    for (const item of items) {
      if (!(ENTITLEMENT_STATUSES as readonly string[]).includes(item.status)) {
        throw new Finance360Error("invalid", `status ${item.status} is invalid`);
      }
      const confidence = Math.max(0, Math.min(1, item.confidence));
      await tx.query(
        `INSERT INTO entitlements
           (workspace_id, member_id, catalog_id, status, confidence, estimate_min, estimate_max,
            estimate_note, missing_facts_json, facts_snapshot_json, deadline, documents_json,
            formal_link, source, checked_date, year, last_evaluated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12::jsonb, $13, $14, $15, $16, now())
         ON CONFLICT (workspace_id, member_id, catalog_id) DO UPDATE SET
           status = EXCLUDED.status, confidence = EXCLUDED.confidence,
           estimate_min = EXCLUDED.estimate_min, estimate_max = EXCLUDED.estimate_max,
           estimate_note = EXCLUDED.estimate_note, missing_facts_json = EXCLUDED.missing_facts_json,
           facts_snapshot_json = EXCLUDED.facts_snapshot_json, deadline = EXCLUDED.deadline,
           documents_json = EXCLUDED.documents_json, formal_link = EXCLUDED.formal_link,
           source = EXCLUDED.source, checked_date = EXCLUDED.checked_date, year = EXCLUDED.year,
           last_evaluated_at = now()`,
        [
          workspaceId,
          memberId,
          item.catalogId,
          item.status,
          confidence,
          item.estimateMin ?? null,
          item.estimateMax ?? null,
          nullableText(item.estimateNote, 400),
          JSON.stringify(item.missingFacts ?? []),
          JSON.stringify(item.factsSnapshot ?? {}),
          item.deadline ?? null,
          JSON.stringify(item.documents ?? []),
          nullableText(item.officialLink, 500),
          nullableText(item.source, 500),
          item.checkedDate ?? null,
          item.year ?? null,
        ],
      );
    }
    if (items.length > 0) {
      const catalogIds = items.map((item) => item.catalogId);
      await tx.query(
        `DELETE FROM entitlements WHERE workspace_id = $1 AND member_id = $2 AND NOT (catalog_id = ANY($3::text[]))`,
        [workspaceId, memberId, catalogIds],
      );
    } else {
      await tx.query(`DELETE FROM entitlements WHERE workspace_id = $1 AND member_id = $2`, [
        workspaceId,
        memberId,
      ]);
    }
    const rows = await tx.all<EntitlementDbRow>(
      `${ENTITLEMENT_SELECT} WHERE workspace_id = $1 AND member_id = $2 ORDER BY catalog_id`,
      [workspaceId, memberId],
    );
    await audit(tx, workspaceId, "entitlements.replace", "entitlements", memberId, null, {
      count: rows.length,
    });
    return rows.map(entitlementOf);
  });
}

export interface ApplicationRow {
  id: number;
  entitlementId: number;
  status: string;
  documents: unknown[];
  reference: string | null;
  deadline: string | null;
  submittedAt: string | null;
  followUpAt: string | null;
  notes: string | null;
  updatedAt: string;
}

interface ApplicationDbRow {
  id: string;
  entitlementId: string;
  status: string;
  documents: unknown;
  reference: string | null;
  deadline: string | null;
  submittedAt: string | null;
  followUpAt: string | null;
  notes: string | null;
  updatedAt: string;
}

const APPLICATION_SELECT = `SELECT id::text AS id, entitlement_id::text AS "entitlementId", status,
  documents_json AS documents, reference, to_char(deadline, 'YYYY-MM-DD') AS deadline,
  to_char(submitted_at, 'YYYY-MM-DD') AS "submittedAt", to_char(follow_up_at, 'YYYY-MM-DD') AS "followUpAt",
  notes, ${ISO("updated_at")} AS "updatedAt" FROM entitlement_applications`;

const APPLICATION_STATUSES = [
  "not_started",
  "documents_ready",
  "submitted",
  "waiting",
  "approved",
  "denied",
  "paid",
] as const;

function applicationOf(row: ApplicationDbRow): ApplicationRow {
  return {
    id: toNumber(row.id),
    entitlementId: toNumber(row.entitlementId),
    status: row.status,
    documents: Array.isArray(row.documents) ? row.documents : [],
    reference: row.reference,
    deadline: row.deadline,
    submittedAt: row.submittedAt,
    followUpAt: row.followUpAt,
    notes: row.notes,
    updatedAt: row.updatedAt,
  };
}

export async function listEntitlementApplications(
  client: SqlClient,
  workspaceId: string,
): Promise<ApplicationRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ApplicationDbRow>(
      `${APPLICATION_SELECT} WHERE workspace_id = $1 ORDER BY id DESC`,
      [workspaceId],
    );
    return rows.map(applicationOf);
  });
}

export async function saveEntitlementApplication(
  client: SqlClient,
  workspaceId: string,
  input: {
    id?: number;
    entitlementId: number;
    status: string;
    documents?: unknown[];
    reference?: string | null;
    deadline?: string | null;
    submittedAt?: string | null;
    followUpAt?: string | null;
    notes?: string | null;
  },
): Promise<ApplicationRow> {
  if (!(APPLICATION_STATUSES as readonly string[]).includes(input.status)) {
    throw new Finance360Error("invalid", "application status is invalid");
  }
  for (const value of [input.deadline, input.submittedAt, input.followUpAt]) {
    if (value != null && !DATE_RE.test(value)) {
      throw new Finance360Error("invalid", "application dates must be YYYY-MM-DD");
    }
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const entitlement = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM entitlements WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.entitlementId],
    );
    if (!entitlement) throw new Finance360Error("not-found", "Entitlement not found");
    let id: string;
    let before: ApplicationDbRow | null = null;
    if (input.id !== undefined) {
      before =
        (await tx.get<ApplicationDbRow>(
          `${APPLICATION_SELECT} WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
          [workspaceId, input.id],
        )) ?? null;
      if (!before) throw new Finance360Error("not-found", "Application not found");
      id = before.id;
      await tx.query(
        `UPDATE entitlement_applications SET status = $1, documents_json = $2::jsonb, reference = $3,
           deadline = $4, submitted_at = $5, follow_up_at = $6, notes = $7, updated_at = now()
         WHERE workspace_id = $8 AND id = $9`,
        [
          input.status,
          JSON.stringify(input.documents ?? []),
          nullableText(input.reference, 120),
          input.deadline ?? null,
          input.submittedAt ?? null,
          input.followUpAt ?? null,
          nullableText(input.notes, 1_000),
          workspaceId,
          id,
        ],
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO entitlement_applications
           (workspace_id, entitlement_id, status, documents_json, reference, deadline, submitted_at,
            follow_up_at, notes)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9) RETURNING id::text AS id`,
        [
          workspaceId,
          input.entitlementId,
          input.status,
          JSON.stringify(input.documents ?? []),
          nullableText(input.reference, 120),
          input.deadline ?? null,
          input.submittedAt ?? null,
          input.followUpAt ?? null,
          nullableText(input.notes, 1_000),
        ],
      );
      id = inserted!.id;
    }
    const row = await tx.get<ApplicationDbRow>(
      `${APPLICATION_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = applicationOf(row!);
    await audit(
      tx,
      workspaceId,
      before ? "application.update" : "application.create",
      "entitlement_applications",
      after.id,
      before ? applicationOf(before) : null,
      after,
    );
    return after;
  });
}

// ---- Protection terms and claims ----------------------------------------------------------

export interface PolicyTermsRow {
  id: number;
  policyId: number;
  memberId: number | null;
  sumInsured: number | null;
  deductible: number | null;
  waitingPeriod: string | null;
  exclusions: unknown[];
  indexation: string | null;
  taxRecognition: string | null;
  linkedObligation: string | null;
  beneficiary: string | null;
  renewalDate: string | null;
  terms: Record<string, unknown>;
  updatedAt: string;
}

interface PolicyTermsDbRow {
  id: string;
  policyId: string;
  memberId: string | null;
  sumInsured: string | null;
  deductible: string | null;
  waitingPeriod: string | null;
  exclusions: unknown;
  indexation: string | null;
  taxRecognition: string | null;
  linkedObligation: string | null;
  beneficiary: string | null;
  renewalDate: string | null;
  terms: unknown;
  updatedAt: string;
}

const TERMS_SELECT = `SELECT id::text AS id, policy_id::text AS "policyId", member_id::text AS "memberId",
  sum_insured::text AS "sumInsured", deductible::text AS deductible, waiting_period AS "waitingPeriod",
  exclusions_json AS exclusions, indexation, tax_recognition AS "taxRecognition",
  linked_obligation AS "linkedObligation", beneficiary, to_char(renewal_date, 'YYYY-MM-DD') AS "renewalDate",
  terms_json AS terms, ${ISO("updated_at")} AS "updatedAt" FROM insurance_policy_terms`;

function termsOf(row: PolicyTermsDbRow): PolicyTermsRow {
  return {
    id: toNumber(row.id),
    policyId: toNumber(row.policyId),
    memberId: row.memberId === null ? null : toNumber(row.memberId),
    sumInsured: row.sumInsured === null ? null : toNumber(row.sumInsured),
    deductible: row.deductible === null ? null : toNumber(row.deductible),
    waitingPeriod: row.waitingPeriod,
    exclusions: Array.isArray(row.exclusions) ? row.exclusions : [],
    indexation: row.indexation,
    taxRecognition: row.taxRecognition,
    linkedObligation: row.linkedObligation,
    beneficiary: row.beneficiary,
    renewalDate: row.renewalDate,
    terms: row.terms && typeof row.terms === "object" ? (row.terms as Record<string, unknown>) : {},
    updatedAt: row.updatedAt,
  };
}

export async function getPolicyTerms(
  client: SqlClient,
  workspaceId: string,
  policyId: number,
): Promise<PolicyTermsRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<PolicyTermsDbRow>(
      `${TERMS_SELECT} WHERE workspace_id = $1 AND policy_id = $2 ORDER BY id DESC LIMIT 1`,
      [workspaceId, policyId],
    );
    return row ? termsOf(row) : null;
  });
}

export async function upsertPolicyTerms(
  client: SqlClient,
  workspaceId: string,
  policyId: number,
  input: {
    memberId?: number | null;
    sumInsured?: number | null;
    deductible?: number | null;
    waitingPeriod?: string | null;
    exclusions?: unknown[];
    indexation?: string | null;
    taxRecognition?: string | null;
    linkedObligation?: string | null;
    beneficiary?: string | null;
    renewalDate?: string | null;
    terms?: Record<string, unknown>;
  },
): Promise<PolicyTermsRow> {
  if (input.renewalDate != null && !DATE_RE.test(input.renewalDate)) {
    throw new Finance360Error("invalid", "renewalDate must be YYYY-MM-DD");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const policy = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM insurance_policies WHERE workspace_id = $1 AND id = $2 AND archived = false`,
      [workspaceId, policyId],
    );
    if (!policy) throw new Finance360Error("not-found", "Policy not found");
    const existing = await tx.get<PolicyTermsDbRow>(
      `${TERMS_SELECT} WHERE workspace_id = $1 AND policy_id = $2 ORDER BY id DESC LIMIT 1`,
      [workspaceId, policyId],
    );
    if (existing) {
      await tx.query(
        `UPDATE insurance_policy_terms SET member_id = $1, sum_insured = $2, deductible = $3,
           waiting_period = $4, exclusions_json = $5::jsonb, indexation = $6, tax_recognition = $7,
           linked_obligation = $8, beneficiary = $9, renewal_date = $10, terms_json = $11::jsonb,
           updated_at = now()
         WHERE workspace_id = $12 AND id = $13`,
        [
          input.memberId ?? null,
          input.sumInsured ?? null,
          input.deductible ?? null,
          nullableText(input.waitingPeriod, 120),
          JSON.stringify(input.exclusions ?? []),
          nullableText(input.indexation, 120),
          nullableText(input.taxRecognition, 120),
          nullableText(input.linkedObligation, 200),
          nullableText(input.beneficiary, 120),
          input.renewalDate ?? null,
          JSON.stringify(input.terms ?? {}),
          workspaceId,
          existing.id,
        ],
      );
    } else {
      await tx.query(
        `INSERT INTO insurance_policy_terms
           (workspace_id, policy_id, member_id, sum_insured, deductible, waiting_period,
            exclusions_json, indexation, tax_recognition, linked_obligation, beneficiary,
            renewal_date, terms_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13::jsonb)`,
        [
          workspaceId,
          policyId,
          input.memberId ?? null,
          input.sumInsured ?? null,
          input.deductible ?? null,
          nullableText(input.waitingPeriod, 120),
          JSON.stringify(input.exclusions ?? []),
          nullableText(input.indexation, 120),
          nullableText(input.taxRecognition, 120),
          nullableText(input.linkedObligation, 200),
          nullableText(input.beneficiary, 120),
          input.renewalDate ?? null,
          JSON.stringify(input.terms ?? {}),
        ],
      );
    }
    const row = await tx.get<PolicyTermsDbRow>(
      `${TERMS_SELECT} WHERE workspace_id = $1 AND policy_id = $2 ORDER BY id DESC LIMIT 1`,
      [workspaceId, policyId],
    );
    const after = termsOf(row!);
    await audit(
      tx,
      workspaceId,
      "policy_terms.upsert",
      "insurance_policy_terms",
      after.id,
      existing ? termsOf(existing) : null,
      after,
    );
    return after;
  });
}

export interface ClaimRow {
  id: number;
  policyId: number;
  status: string;
  eventDate: string | null;
  submittedAt: string | null;
  amountClaimed: number | null;
  amountPaid: number | null;
  documents: unknown[];
  nextStep: string | null;
  notes: string | null;
  updatedAt: string;
}

interface ClaimDbRow {
  id: string;
  policyId: string;
  status: string;
  eventDate: string | null;
  submittedAt: string | null;
  amountClaimed: string | null;
  amountPaid: string | null;
  documents: unknown;
  nextStep: string | null;
  notes: string | null;
  updatedAt: string;
}

const CLAIM_SELECT = `SELECT id::text AS id, policy_id::text AS "policyId", status,
  to_char(event_date, 'YYYY-MM-DD') AS "eventDate", to_char(submitted_at, 'YYYY-MM-DD') AS "submittedAt",
  amount_claimed::text AS "amountClaimed", amount_paid::text AS "amountPaid",
  documents_json AS documents, next_step AS "nextStep", notes, ${ISO("updated_at")} AS "updatedAt"
  FROM insurance_claims`;

const CLAIM_STATUSES = [
  "draft",
  "submitted",
  "in_review",
  "approved",
  "denied",
  "paid",
  "closed",
] as const;

function claimOf(row: ClaimDbRow): ClaimRow {
  return {
    id: toNumber(row.id),
    policyId: toNumber(row.policyId),
    status: row.status,
    eventDate: row.eventDate,
    submittedAt: row.submittedAt,
    amountClaimed: row.amountClaimed === null ? null : toNumber(row.amountClaimed),
    amountPaid: row.amountPaid === null ? null : toNumber(row.amountPaid),
    documents: Array.isArray(row.documents) ? row.documents : [],
    nextStep: row.nextStep,
    notes: row.notes,
    updatedAt: row.updatedAt,
  };
}

export async function listInsuranceClaims(
  client: SqlClient,
  workspaceId: string,
): Promise<ClaimRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ClaimDbRow>(
      `${CLAIM_SELECT} WHERE workspace_id = $1 ORDER BY updated_at DESC, id DESC LIMIT 200`,
      [workspaceId],
    );
    return rows.map(claimOf);
  });
}

export async function saveInsuranceClaim(
  client: SqlClient,
  workspaceId: string,
  input: {
    id?: number;
    policyId: number;
    status?: string;
    eventDate?: string | null;
    submittedAt?: string | null;
    amountClaimed?: number | null;
    amountPaid?: number | null;
    documents?: unknown[];
    nextStep?: string | null;
    notes?: string | null;
  },
): Promise<ClaimRow> {
  const status = input.status ?? "draft";
  if (!(CLAIM_STATUSES as readonly string[]).includes(status)) {
    throw new Finance360Error("invalid", "claim status is invalid");
  }
  for (const value of [input.eventDate, input.submittedAt]) {
    if (value != null && !DATE_RE.test(value))
      throw new Finance360Error("invalid", "claim dates must be YYYY-MM-DD");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const policy = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM insurance_policies WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.policyId],
    );
    if (!policy) throw new Finance360Error("not-found", "Policy not found");
    let id: string;
    let before: ClaimDbRow | null = null;
    if (input.id !== undefined) {
      before =
        (await tx.get<ClaimDbRow>(
          `${CLAIM_SELECT} WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
          [workspaceId, input.id],
        )) ?? null;
      if (!before) throw new Finance360Error("not-found", "Claim not found");
      id = before.id;
      await tx.query(
        `UPDATE insurance_claims SET status = $1, event_date = $2, submitted_at = $3,
           amount_claimed = $4, amount_paid = $5, documents_json = $6::jsonb, next_step = $7,
           notes = $8, updated_at = now()
         WHERE workspace_id = $9 AND id = $10`,
        [
          status,
          input.eventDate ?? null,
          input.submittedAt ?? null,
          input.amountClaimed ?? null,
          input.amountPaid ?? null,
          JSON.stringify(input.documents ?? []),
          nullableText(input.nextStep, 300),
          nullableText(input.notes, 1_000),
          workspaceId,
          id,
        ],
      );
    } else {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO insurance_claims
           (workspace_id, policy_id, status, event_date, submitted_at, amount_claimed, amount_paid,
            documents_json, next_step, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10) RETURNING id::text AS id`,
        [
          workspaceId,
          input.policyId,
          status,
          input.eventDate ?? null,
          input.submittedAt ?? null,
          input.amountClaimed ?? null,
          input.amountPaid ?? null,
          JSON.stringify(input.documents ?? []),
          nullableText(input.nextStep, 300),
          nullableText(input.notes, 1_000),
        ],
      );
      id = inserted!.id;
    }
    const row = await tx.get<ClaimDbRow>(`${CLAIM_SELECT} WHERE workspace_id = $1 AND id = $2`, [
      workspaceId,
      id,
    ]);
    const after = claimOf(row!);
    await audit(
      tx,
      workspaceId,
      before ? "claim.update" : "claim.create",
      "insurance_claims",
      after.id,
      before ? claimOf(before) : null,
      after,
    );
    return after;
  });
}

// ---- Pension snapshots --------------------------------------------------------------------

export interface PensionSnapshotRow {
  id: number;
  fundId: string;
  manager: string;
  wrapper: string;
  track: string;
  trackFamily: string | null;
  periodMonths: number;
  returnNet: number | null;
  returnGross: number | null;
  feeStructure: Record<string, unknown>;
  sharpe: number | null;
  aum: number | null;
  risk: string | null;
  liquidity: string | null;
  taxEvent: string | null;
  source: string;
  attribution: string;
  licenceReference: string | null;
  fetchedAt: string;
  expiresAt: string | null;
  asOf: string;
}

interface PensionSnapshotDbRow {
  id: string;
  fundId: string;
  manager: string;
  wrapper: string;
  track: string;
  trackFamily: string | null;
  periodMonths: number;
  returnNet: string | null;
  returnGross: string | null;
  feeStructure: unknown;
  sharpe: string | null;
  aum: string | null;
  risk: string | null;
  liquidity: string | null;
  taxEvent: string | null;
  source: string;
  attribution: string;
  licenceReference: string | null;
  fetchedAt: string;
  expiresAt: string | null;
  asOf: string;
}

const SNAPSHOT_SELECT = `SELECT id::text AS id, fund_id AS "fundId", manager, wrapper, track,
  track_family AS "trackFamily", period_months AS "periodMonths", return_net::text AS "returnNet",
  return_gross::text AS "returnGross", fee_structure_json AS "feeStructure", sharpe::text AS sharpe,
  aum::text AS aum, risk, liquidity, tax_event AS "taxEvent", source, attribution,
  licence_reference AS "licenceReference", ${ISO("fetched_at")} AS "fetchedAt",
  ${ISO("expires_at")} AS "expiresAt", to_char(as_of, 'YYYY-MM-DD') AS "asOf"
  FROM pension_fund_snapshots`;

function numberOrNull(value: string | null): number | null {
  return value === null ? null : toNumber(value);
}

function snapshotOf(row: PensionSnapshotDbRow): PensionSnapshotRow {
  return {
    id: toNumber(row.id),
    fundId: row.fundId,
    manager: row.manager,
    wrapper: row.wrapper,
    track: row.track,
    trackFamily: row.trackFamily,
    periodMonths: toNumber(row.periodMonths),
    returnNet: numberOrNull(row.returnNet),
    returnGross: numberOrNull(row.returnGross),
    feeStructure:
      row.feeStructure && typeof row.feeStructure === "object"
        ? (row.feeStructure as Record<string, unknown>)
        : {},
    sharpe: numberOrNull(row.sharpe),
    aum: numberOrNull(row.aum),
    risk: row.risk,
    liquidity: row.liquidity,
    taxEvent: row.taxEvent,
    source: row.source,
    attribution: row.attribution,
    licenceReference: row.licenceReference,
    fetchedAt: row.fetchedAt,
    expiresAt: row.expiresAt,
    asOf: row.asOf,
  };
}

export async function listPensionSnapshots(
  client: SqlClient,
  workspaceId: string,
  options: { asOf?: string; includeExpired?: boolean } = {},
): Promise<PensionSnapshotRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const clauses = ["workspace_id = $1"];
    const params: SqlValue[] = [workspaceId];
    if (options.asOf) {
      if (!DATE_RE.test(options.asOf))
        throw new Finance360Error("invalid", "asOf must be YYYY-MM-DD");
      params.push(options.asOf);
      clauses.push(`as_of = $${params.length}`);
    }
    if (!options.includeExpired) clauses.push("(expires_at IS NULL OR expires_at > now())");
    const rows = await tx.all<PensionSnapshotDbRow>(
      `${SNAPSHOT_SELECT} WHERE ${clauses.join(" AND ")} ORDER BY wrapper, track, fund_id, period_months`,
      params,
    );
    return rows.map(snapshotOf);
  });
}

export async function upsertPensionSnapshot(
  client: SqlClient,
  workspaceId: string,
  input: {
    fundId: string;
    manager: string;
    wrapper: string;
    track: string;
    trackFamily?: string | null;
    periodMonths: number;
    returnNet?: number | null;
    returnGross?: number | null;
    feeStructure?: Record<string, unknown>;
    sharpe?: number | null;
    aum?: number | null;
    risk?: string | null;
    liquidity?: string | null;
    taxEvent?: string | null;
    source: string;
    attribution: string;
    licenceReference: string;
    expiresAt?: string | null;
    asOf: string;
  },
): Promise<PensionSnapshotRow> {
  if (![1, 12, 36, 60].includes(input.periodMonths)) {
    throw new Finance360Error("invalid", "periodMonths must be 1, 12, 36 or 60");
  }
  const fundId = clean(input.fundId, 80);
  const source = clean(input.source, 120);
  const attribution = clean(input.attribution, 200);
  const licenceReference = clean(input.licenceReference, 200);
  if (!fundId || !source || !attribution) {
    throw new Finance360Error("invalid", "fundId, source and attribution are required");
  }
  if (!licenceReference) {
    throw new Finance360Error(
      "invalid",
      "A licensed snapshot needs a licence reference; use link-only otherwise",
    );
  }
  if (!DATE_RE.test(input.asOf)) throw new Finance360Error("invalid", "asOf must be YYYY-MM-DD");
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO pension_fund_snapshots
         (workspace_id, fund_id, manager, wrapper, track, track_family, period_months, return_net,
          return_gross, fee_structure_json, sharpe, aum, risk, liquidity, tax_event, source,
          attribution, licence_reference, expires_at, as_of)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       ON CONFLICT (workspace_id, fund_id, track, period_months, as_of) DO UPDATE SET
         manager = EXCLUDED.manager, wrapper = EXCLUDED.wrapper, track_family = EXCLUDED.track_family,
         return_net = EXCLUDED.return_net, return_gross = EXCLUDED.return_gross,
         fee_structure_json = EXCLUDED.fee_structure_json, sharpe = EXCLUDED.sharpe, aum = EXCLUDED.aum,
         risk = EXCLUDED.risk, liquidity = EXCLUDED.liquidity, tax_event = EXCLUDED.tax_event,
         source = EXCLUDED.source, attribution = EXCLUDED.attribution,
         licence_reference = EXCLUDED.licence_reference, expires_at = EXCLUDED.expires_at,
         fetched_at = now()
       RETURNING id::text AS id`,
      [
        workspaceId,
        fundId,
        clean(input.manager, 120),
        clean(input.wrapper, 60),
        clean(input.track, 120),
        nullableText(input.trackFamily, 60),
        input.periodMonths,
        input.returnNet ?? null,
        input.returnGross ?? null,
        JSON.stringify(input.feeStructure ?? {}),
        input.sharpe ?? null,
        input.aum ?? null,
        nullableText(input.risk, 40),
        nullableText(input.liquidity, 120),
        nullableText(input.taxEvent, 120),
        source,
        attribution,
        licenceReference,
        input.expiresAt ?? null,
        input.asOf,
      ],
    );
    const row = await tx.get<PensionSnapshotDbRow>(
      `${SNAPSHOT_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, inserted!.id],
    );
    const after = snapshotOf(row!);
    await audit(
      tx,
      workspaceId,
      "pension_snapshot.upsert",
      "pension_fund_snapshots",
      after.id,
      null,
      after,
    );
    return after;
  });
}

// ---- Recommendations ----------------------------------------------------------------------

export interface RecommendationRow {
  id: number;
  memberId: number | null;
  kind: string;
  title: string;
  why: string;
  evidence: unknown;
  missingFacts: string[];
  estimateMin: number | null;
  estimateMax: number | null;
  estimateLabel: string | null;
  confidence: number;
  nextAction: string;
  deepLink: string | null;
  source: string;
  asOf: string;
  expiresAt: string | null;
  priority: number;
  dueDate: string | null;
  status: string;
  snoozedUntil: string | null;
  completedAt: string | null;
  dedupeKey: string;
}

interface RecommendationDbRow {
  id: string;
  memberId: string | null;
  kind: string;
  title: string;
  why: string;
  evidence: unknown;
  missingFacts: unknown;
  estimateMin: string | null;
  estimateMax: string | null;
  estimateLabel: string | null;
  confidence: string;
  nextAction: string;
  deepLink: string | null;
  source: string;
  asOf: string;
  expiresAt: string | null;
  priority: string;
  dueDate: string | null;
  status: string;
  snoozedUntil: string | null;
  completedAt: string | null;
  dedupeKey: string;
}

const REC_SELECT = `SELECT id::text AS id, member_id::text AS "memberId", kind, title, why,
  evidence_json AS evidence, missing_facts_json AS "missingFacts", estimate_min::text AS "estimateMin",
  estimate_max::text AS "estimateMax", estimate_label AS "estimateLabel", confidence::text AS confidence,
  next_action AS "nextAction", deep_link AS "deepLink", source, to_char(as_of, 'YYYY-MM-DD') AS "asOf",
  ${ISO("expires_at")} AS "expiresAt", priority::text AS priority,
  to_char(due_date, 'YYYY-MM-DD') AS "dueDate", status,
  ${ISO("snoozed_until")} AS "snoozedUntil", ${ISO("completed_at")} AS "completedAt",
  dedupe_key AS "dedupeKey"
  FROM recommendations`;

function recommendationOf(row: RecommendationDbRow): RecommendationRow {
  return {
    id: toNumber(row.id),
    memberId: row.memberId === null ? null : toNumber(row.memberId),
    kind: row.kind,
    title: row.title,
    why: row.why,
    evidence: row.evidence ?? [],
    missingFacts: Array.isArray(row.missingFacts) ? (row.missingFacts as string[]) : [],
    estimateMin: row.estimateMin === null ? null : toNumber(row.estimateMin),
    estimateMax: row.estimateMax === null ? null : toNumber(row.estimateMax),
    estimateLabel: row.estimateLabel,
    confidence: toNumber(row.confidence),
    nextAction: row.nextAction,
    deepLink: row.deepLink,
    source: row.source,
    asOf: row.asOf,
    expiresAt: row.expiresAt,
    priority: toNumber(row.priority),
    dueDate: row.dueDate,
    status: row.status,
    snoozedUntil: row.snoozedUntil,
    completedAt: row.completedAt,
    dedupeKey: row.dedupeKey,
  };
}

export async function listRecommendations(
  client: SqlClient,
  workspaceId: string,
  options: { status?: "open" | "done" | "snoozed" | "dismissed"; limit?: number } = {},
): Promise<RecommendationRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const clauses = ["workspace_id = $1"];
    const params: SqlValue[] = [workspaceId];
    if (options.status) {
      params.push(options.status);
      clauses.push(`status = $${params.length}`);
    }
    const limit = Math.max(1, Math.min(options.limit ?? 200, 500));
    params.push(limit);
    const rows = await tx.all<RecommendationDbRow>(
      `${REC_SELECT} WHERE ${clauses.join(" AND ")} ORDER BY priority DESC, due_date NULLS LAST, id LIMIT $${params.length}`,
      params,
    );
    return rows.map(recommendationOf);
  });
}

export interface RecommendationUpsert {
  memberId?: number | null;
  kind: string;
  title: string;
  why: string;
  evidence: unknown[];
  missingFacts?: string[];
  estimateMin?: number | null;
  estimateMax?: number | null;
  estimateLabel?: string | null;
  confidence: number;
  nextAction: string;
  deepLink: string;
  source: string;
  asOf: string;
  expiresAt?: string | null;
  priority: number;
  dueDate?: string | null;
  dedupeKey: string;
}

export async function upsertRecommendations(
  client: SqlClient,
  workspaceId: string,
  items: RecommendationUpsert[],
): Promise<RecommendationRow[]> {
  const saved: RecommendationRow[] = [];
  if (items.length === 0) return saved;
  return withWorkspace(client, workspaceId, async (tx) => {
    for (const item of items) {
      if (
        !item.dedupeKey.trim() ||
        !item.title.trim() ||
        !item.why.trim() ||
        !item.nextAction.trim()
      ) {
        throw new Finance360Error(
          "invalid",
          "recommendation needs dedupeKey, title, why and nextAction",
        );
      }
      if (!Array.isArray(item.evidence) || item.evidence.length === 0) {
        throw new Finance360Error("invalid", "recommendation needs evidence");
      }
      if (!DATE_RE.test(item.asOf)) throw new Finance360Error("invalid", "asOf must be YYYY-MM-DD");
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO recommendations
           (workspace_id, member_id, kind, title, why, evidence_json, missing_facts_json, estimate_min,
            estimate_max, estimate_label, confidence, next_action, deep_link, source, as_of, expires_at,
            priority, due_date, dedupe_key)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
         ON CONFLICT (workspace_id, dedupe_key) DO UPDATE SET
           member_id = EXCLUDED.member_id, kind = EXCLUDED.kind, title = EXCLUDED.title, why = EXCLUDED.why,
           evidence_json = EXCLUDED.evidence_json, missing_facts_json = EXCLUDED.missing_facts_json,
           estimate_min = EXCLUDED.estimate_min, estimate_max = EXCLUDED.estimate_max,
           estimate_label = EXCLUDED.estimate_label, confidence = EXCLUDED.confidence,
           next_action = EXCLUDED.next_action, deep_link = EXCLUDED.deep_link, source = EXCLUDED.source,
           as_of = EXCLUDED.as_of, expires_at = EXCLUDED.expires_at, priority = EXCLUDED.priority,
           due_date = EXCLUDED.due_date, updated_at = now()
         RETURNING id::text AS id`,
        [
          workspaceId,
          item.memberId ?? null,
          clean(item.kind, 40),
          clean(item.title, 200),
          clean(item.why, 1_000),
          JSON.stringify(item.evidence),
          JSON.stringify(item.missingFacts ?? []),
          item.estimateMin ?? null,
          item.estimateMax ?? null,
          nullableText(item.estimateLabel, 200),
          Math.max(0, Math.min(1, item.confidence)),
          clean(item.nextAction, 500),
          clean(item.deepLink, 300),
          clean(item.source, 500),
          item.asOf,
          item.expiresAt ?? null,
          item.priority,
          item.dueDate ?? null,
          clean(item.dedupeKey, 200),
        ],
      );
      const row = await tx.get<RecommendationDbRow>(
        `${REC_SELECT} WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, inserted!.id],
      );
      const after = recommendationOf(row!);
      await audit(tx, workspaceId, "recommendation.upsert", "recommendations", after.id, null, {
        dedupeKey: after.dedupeKey,
        kind: after.kind,
      });
      saved.push(after);
    }
    return saved;
  });
}

export async function setRecommendationStatus(
  client: SqlClient,
  workspaceId: string,
  id: number,
  input: {
    status: "open" | "done" | "snoozed" | "dismissed";
    snoozedUntil?: string | null;
  },
): Promise<RecommendationRow | null> {
  if (!["open", "done", "snoozed", "dismissed"].includes(input.status)) {
    throw new Finance360Error("invalid", "status is invalid");
  }
  if (input.snoozedUntil != null && Number.isNaN(Date.parse(input.snoozedUntil))) {
    throw new Finance360Error("invalid", "snoozedUntil must be an ISO timestamp");
  }
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<RecommendationDbRow>(
      `${REC_SELECT} WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
      [workspaceId, id],
    );
    if (!before) return null;
    await tx.query(
      `UPDATE recommendations SET status = $1,
         snoozed_until = CASE WHEN $1 = 'snoozed' THEN $2::timestamptz ELSE NULL END,
         completed_at = CASE WHEN $1 = 'done' THEN now() ELSE NULL END,
         dismissed_at = CASE WHEN $1 = 'dismissed' THEN now() ELSE NULL END,
         updated_at = now()
       WHERE workspace_id = $3 AND id = $4`,
      [input.status, input.snoozedUntil ?? null, workspaceId, id],
    );
    const row = await tx.get<RecommendationDbRow>(
      `${REC_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    const after = recommendationOf(row!);
    await audit(
      tx,
      workspaceId,
      "recommendation.status",
      "recommendations",
      id,
      recommendationOf(before),
      after,
    );
    return after;
  });
}
