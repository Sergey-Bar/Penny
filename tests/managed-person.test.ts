import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, createManualTransaction } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  createManagedPerson,
  getManagedPerson,
  getManagedPersonFor,
  listManagedPersons,
  managedPersonReminder,
  managedPersonReport,
  updateManagedPerson,
} from "@/server/household/managed";

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase("penny_managed_person");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (name, slug) VALUES ('Home', 'home')");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("managed person under a continuing POA", () => {
  it("creates a separate workspace and records the guardian role and POA", async () => {
    const person = await createManagedPerson({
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
    expect((await listManagedPersons(null)).map((row) => row.id)).toContain(person.id);
    expect((await getManagedPerson(person.id))?.poaStatus).toBe("pending");
  });

  it("reminds before activation and around the review date", async () => {
    const person = await createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
      poaStatus: "pending",
    });
    expect(managedPersonReminder(person, "2026-12-08").reason).toBe("pending");
    const active = (await updateManagedPerson(person.id, {
      poaStatus: "active",
      reviewDate: "2026-12-20",
    }))!;
    expect(managedPersonReminder(active, "2026-12-08").due).toBe(true);
    const later = (await updateManagedPerson(person.id, { reviewDate: "2027-12-20" }))!;
    expect(managedPersonReminder(later, "2026-12-08").due).toBe(false);
    expect(await updateManagedPerson(9999, { poaStatus: "active" })).toBeNull();
  });

  it("builds the yearly income/expenses/balances report from the managed workspace", async () => {
    const person = await createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
      poaStatus: "active",
    });
    const account = await createAccount(db.owner, String(person.workspaceId), { label: "Bank" });
    await createManualTransaction(db.owner, String(person.workspaceId), {
      accountNumber: account.number,
      kind: "income",
      date: "2026-01-05",
      amount: "1838",
      description: "Old-age pension",
    });
    await createManualTransaction(db.owner, String(person.workspaceId), {
      accountNumber: account.number,
      kind: "expense",
      date: "2026-01-10",
      amount: "2000",
      description: "Aide",
    });
    const report = await managedPersonReport(person, "2026-01-01", "2026-01-31", 5_000);
    expect(report.income).toBe(1_838);
    expect(report.expenses).toBe(2_000);
    expect(report.closingBalance).toBe(4_838);
    expect(report.csv).toContain("summary,closing,4838");
  });

  it("shows a managed person only to its guardian or an admin once access control is on", async () => {
    const anyone = await createManagedPerson({
      personName: "Ruth",
      guardianUserId: null,
      guardianRole: "guardian",
    });
    // Single-user mode: no accounts, so the one user sees everything.
    expect((await getManagedPersonFor(anyone.id, null))?.id).toBe(anyone.id);

    const createUser = async (name: string, username: string, isAdmin = false) => {
      const row = await db.owner.get<{ id: string }>(
        `INSERT INTO app_users (name, username, password_hash, is_admin)
         VALUES ($1, $2, 'x', $3) RETURNING id::text AS id`,
        [name, username, isAdmin],
      );
      return { id: Number(row!.id), name, username, isAdmin };
    };
    const user = (id: number, isAdmin = false) => ({ id, name: "", username: "", isAdmin });
    const admin = user((await createUser("Owner", "owner", true)).id, true);
    const guardian = user((await createUser("Guardian", "guardian")).id);
    const stranger = user((await createUser("Stranger", "stranger")).id);
    const ward = await createManagedPerson({
      personName: "Dan",
      guardianUserId: guardian.id,
      guardianRole: "guardian",
    });
    expect((await getManagedPersonFor(ward.id, guardian))?.id).toBe(ward.id);
    expect((await getManagedPersonFor(ward.id, admin))?.id).toBe(ward.id);
    expect(await getManagedPersonFor(ward.id, stranger)).toBeNull();
    expect(await getManagedPersonFor(ward.id, null)).toBeNull();
  });
});
