import "server-only";

import {
  accessEnabledInPostgres,
  createManagedPersonRecord,
  getManagedPersonById,
  listManagedPersonsForGuardian,
  managedPersonReport as managedPersonReportRepo,
  updateManagedPersonById,
  type ManagedPerson,
  type ManagedPersonInput,
  type ManagedPersonPatch,
} from "@penny/db";
import { poaReminder } from "@/lib/household-transitions";
import type { AppUser } from "@/server/lib/user-access";
import { requireV3Database } from "@/server/v3/db";

export type { ManagedPerson, ManagedPersonInput, ManagedPersonPatch };

export async function listManagedPersons(guardianUserId: number | null): Promise<ManagedPerson[]> {
  return listManagedPersonsForGuardian(requireV3Database(), guardianUserId);
}

/** Create the managed workspace and its record in one transaction. */
export async function createManagedPerson(input: ManagedPersonInput): Promise<ManagedPerson> {
  return createManagedPersonRecord(requireV3Database(), input);
}

export async function getManagedPerson(id: number): Promise<ManagedPerson | null> {
  return getManagedPersonById(requireV3Database(), id);
}

/**
 * Whose managed persons a caller may see: null means all (single-user mode, or an admin);
 * otherwise only those they are guardian of (-1, nobody, when no one is signed in).
 */
export async function managedGuardianScope(user: AppUser | null): Promise<number | null> {
  const enabled = await accessEnabledInPostgres(requireV3Database());
  if (!enabled || user?.isAdmin) return null;
  return user?.id ?? -1;
}

/** The managed person, or null when it does not exist or the caller is not its guardian. */
export async function getManagedPersonFor(
  id: number,
  user: AppUser | null,
): Promise<ManagedPerson | null> {
  const person = await getManagedPerson(id);
  const scope = await managedGuardianScope(user);
  return person && (scope === null || person.guardianUserId === scope) ? person : null;
}

export async function updateManagedPerson(
  id: number,
  patch: ManagedPersonPatch,
): Promise<ManagedPerson | null> {
  return updateManagedPersonById(requireV3Database(), id, patch);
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
export async function managedPersonReport(
  person: ManagedPerson,
  from: string,
  to: string,
  openingBalance = 0,
) {
  return managedPersonReportRepo(
    requireV3Database(),
    String(person.workspaceId),
    person,
    from,
    to,
    openingBalance,
  );
}
