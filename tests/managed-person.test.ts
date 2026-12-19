import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import {
  createManagedPerson,
  getManagedPerson,
  getManagedPersonFor,
  listManagedPersons,
  managedPersonReminder,
  managedPersonReport,
  updateManagedPerson,
} from "@/server/household/managed";

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
});

afterEach(() => holder.db.close());

describe("managed person under a continuing POA", () => {
  it("creates a separate workspace and records the guardian role and POA", () => {
    const person = createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
      poaDate: "2026-01-01",
      poaStatus: "pending",
      reviewDate: "2026-12-20",
    });
    expect(person.personName).toBe("Ruth");
    expect(person.guardianRole).toBe("guardian");
    expect(person.workspaceId).toBeGreaterThan(1);
    expect(listManagedPersons(null).map((row) => row.id)).toContain(person.id);
    expect(getManagedPerson(person.id)?.poaStatus).toBe("pending");
  });

  it("reminds before activation and around the review date", () => {
    const person = createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
      poaStatus: "pending",
    });
    expect(managedPersonReminder(person, "2026-12-08").reason).toBe("pending");
    const active = updateManagedPerson(person.id, {
      poaStatus: "active",
      reviewDate: "2026-12-20",
    })!;
    expect(managedPersonReminder(active, "2026-12-08").due).toBe(true);
    const later = updateManagedPerson(person.id, { reviewDate: "2027-12-20" })!;
    expect(managedPersonReminder(later, "2026-12-08").due).toBe(false);
    expect(updateManagedPerson(9999, { poaStatus: "active" })).toBeNull();
  });

  it("builds the yearly income/expenses/balances report from the managed workspace", () => {
    const person = createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
      poaStatus: "active",
    });
    createManualTransaction(
      holder.db,
      person.workspaceId,
      { kind: "income", date: "2026-01-05", amount: 1_838, description: "Old-age pension" },
      [],
    );
    createManualTransaction(
      holder.db,
      person.workspaceId,
      { kind: "expense", date: "2026-01-10", amount: 2_000, description: "Aide" },
      [],
    );
    const report = managedPersonReport(person, "2026-01-01", "2026-01-31", 5_000);
    expect(report.income).toBe(1_838);
    expect(report.expenses).toBe(2_000);
    expect(report.closingBalance).toBe(4_838);
    expect(report.csv).toContain("summary,closing,4838");
  });

  it("shows a managed person only to its guardian or an admin once access control is on", async () => {
    const { createUser } = await import("@/server/lib/user-access");
    const anyone = createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
    });
    // Single-user mode: no accounts, so the one user sees everything.
    expect(getManagedPersonFor(anyone.id, null)?.id).toBe(anyone.id);

    const user = (id: number, isAdmin = false) => ({ id, name: "", username: "", isAdmin });
    const admin = user(createUser("Owner", "owner", "owner-password-123", true), true);
    const guardian = user(createUser("Guardian", "guardian", "guardian-password-123"));
    const stranger = user(createUser("Stranger", "stranger", "stranger-password-123"));
    const ward = createManagedPerson({
      personName: "Dan",
      guardianUserId: guardian.id,
      guardianRole: "guardian",
    });
    expect(getManagedPersonFor(ward.id, guardian)?.id).toBe(ward.id);
    expect(getManagedPersonFor(ward.id, admin)?.id).toBe(ward.id);
    expect(getManagedPersonFor(ward.id, stranger)).toBeNull();
    expect(getManagedPersonFor(ward.id, null)).toBeNull();
  });
});
