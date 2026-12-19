import "server-only";

import { getDb } from "@/server/db";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { writeAudit } from "@/server/audit/audit";
import { accessEnabled, type AppUser } from "@/server/lib/user-access";
import { managedPeriodReport, poaReminder } from "@/lib/household-transitions";

export type GuardianRole = "viewer" | "editor" | "guardian";
export type PoaStatus = "none" | "pending" | "active" | "expired";

export interface ManagedPerson {
  id: number;
  workspaceId: number;
  personName: string;
  guardianUserId: number | null;
  guardianRole: GuardianRole;
  poaDate: string | null;
  poaStatus: PoaStatus;
  reviewDate: string | null;
  notes: string | null;
  createdAt: string;
}

interface Row {
  id: number;
  workspace_id: number;
  person_name: string;
  guardian_user_id: number | null;
  guardian_role: GuardianRole;
  poa_date: string | null;
  poa_status: PoaStatus;
  review_date: string | null;
  notes: string | null;
  created_at: string;
}

const rowOf = (row: Row): ManagedPerson => ({
  id: row.id,
  workspaceId: row.workspace_id,
  personName: row.person_name,
  guardianUserId: row.guardian_user_id,
  guardianRole: row.guardian_role,
  poaDate: row.poa_date,
  poaStatus: row.poa_status,
  reviewDate: row.review_date,
  notes: row.notes,
  createdAt: row.created_at,
});

export function listManagedPersons(guardianUserId: number | null): ManagedPerson[] {
  const db = getDb();
  const rows = guardianUserId
    ? (db
        .prepare(
          "SELECT * FROM managed_persons WHERE guardian_user_id = ? ORDER BY created_at DESC, id DESC",
        )
        .all(guardianUserId) as Row[])
    : (db
        .prepare("SELECT * FROM managed_persons ORDER BY created_at DESC, id DESC")
        .all() as Row[]);
  return rows.map(rowOf);
}

/** Create the managed workspace and its record in one transaction. */
export function createManagedPerson(input: {
  personName: string;
  guardianUserId: number | null;
  guardianRole: GuardianRole;
  poaDate?: string | null;
  poaStatus?: PoaStatus;
  reviewDate?: string | null;
  notes?: string | null;
}): ManagedPerson {
  const name = input.personName.trim().slice(0, 80);
  if (!name) throw new Error("personName is required");
  const workspace = createWorkspace(`Managed: ${name}`.slice(0, 60));
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO managed_persons
        (workspace_id, person_name, guardian_user_id, guardian_role, poa_date, poa_status, review_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      workspace.id,
      name,
      input.guardianUserId,
      input.guardianRole,
      input.poaDate ?? null,
      input.poaStatus ?? "pending",
      input.reviewDate ?? null,
      input.notes?.slice(0, 500) ?? null,
    );
  writeAudit({
    workspaceId: workspace.id,
    actor: "user",
    action: "managed.create",
    entityType: "managed_persons",
    entityId: Number(result.lastInsertRowid),
    after: { personName: name, guardianRole: input.guardianRole, poaStatus: input.poaStatus },
  });
  return getManagedPerson(Number(result.lastInsertRowid))!;
}

export function getManagedPerson(id: number): ManagedPerson | null {
  const row = getDb().prepare("SELECT * FROM managed_persons WHERE id = ?").get(id) as
    Row | undefined;
  return row ? rowOf(row) : null;
}

/**
 * Whose managed persons a caller may see: null means all (single-user mode, or an admin);
 * otherwise only those they are guardian of (-1, nobody, when no one is signed in).
 */
export function managedGuardianScope(user: AppUser | null): number | null {
  if (!accessEnabled() || user?.isAdmin) return null;
  return user?.id ?? -1;
}

/** The managed person, or null when it does not exist or the caller is not its guardian. */
export function getManagedPersonFor(id: number, user: AppUser | null): ManagedPerson | null {
  const person = getManagedPerson(id);
  const scope = managedGuardianScope(user);
  return person && (scope === null || person.guardianUserId === scope) ? person : null;
}

export function updateManagedPerson(
  id: number,
  patch: {
    guardianRole?: GuardianRole;
    poaDate?: string | null;
    poaStatus?: PoaStatus;
    reviewDate?: string | null;
    notes?: string | null;
  },
): ManagedPerson | null {
  const current = getManagedPerson(id);
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE managed_persons SET guardian_role = ?, poa_date = ?, poa_status = ?, review_date = ?, notes = ?
       WHERE id = ?`,
    )
    .run(
      patch.guardianRole ?? current.guardianRole,
      patch.poaDate !== undefined ? patch.poaDate : current.poaDate,
      patch.poaStatus ?? current.poaStatus,
      patch.reviewDate !== undefined ? patch.reviewDate : current.reviewDate,
      patch.notes !== undefined ? patch.notes : current.notes,
      id,
    );
  return getManagedPerson(id);
}

export function managedPersonReminder(person: ManagedPerson, today: string) {
  return poaReminder(
    {
      poaDate: person.poaDate,
      poaStatus: person.poaStatus,
      reviewDate: person.reviewDate,
    },
    today,
  );
}

/** The yearly report from the managed workspace's own transactions. */
export function managedPersonReport(
  person: ManagedPerson,
  from: string,
  to: string,
  openingBalance = 0,
) {
  const rows = getDb()
    .prepare(
      `SELECT date, description, charged_amount as amount FROM transactions
       WHERE workspace_id = ? AND deleted_at IS NULL AND status = 'completed'
         AND date >= ? AND date <= ? ORDER BY date`,
    )
    .all(person.workspaceId, from, `${to}T23:59:59`) as {
    date: string;
    description: string;
    amount: number;
  }[];
  return managedPeriodReport({
    person: {
      id: String(person.id),
      name: person.personName,
      guardianName: "",
      role: person.guardianRole,
      poaDate: person.poaDate,
      poaStatus: person.poaStatus,
      accounts: [],
      benefits: [],
      careCosts: [],
      reviewDate: person.reviewDate,
    },
    from,
    to,
    openingBalance,
    entries: rows.map((row) => ({
      date: row.date.slice(0, 10),
      description: row.description,
      amount: row.amount,
    })),
  });
}
