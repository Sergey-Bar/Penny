import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AssetInput } from "@/lib/types";

let assets: typeof import("@/server/db/queries/assets");
let snapshots: typeof import("@/server/household/snapshots");
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let ws = 1;

const asset = (input: Partial<AssetInput> & Pick<AssetInput, "name" | "type">): AssetInput =>
  ({
    currency: "ILS",
    symbol: null,
    quantity: null,
    manualValue: null,
    costBasis: null,
    liquid: true,
    note: null,
    feeDeposit: null,
    feeBalance: null,
    monthlyDeposit: null,
    interestRate: null,
    monthlyPayment: null,
    ...input,
  }) as AssetInput;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-household-"));
  const { getDb } = await import("@/server/db");
  assets = await import("@/server/db/queries/assets");
  snapshots = await import("@/server/household/snapshots");
  createWorkspace = (await import("@/server/db/queries/workspaces")).createWorkspace;
  ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

describe("resource snapshots", () => {
  it("copies totals and ownership without changing later edits", () => {
    assets.createAssets(ws, [
      asset({
        name: "Cash",
        type: "cash",
        manualValue: 1000,
        ownershipSharePct: 50,
        origin: "joint",
      }),
      asset({ name: "Pension", type: "pension", manualValue: 5000, liquid: false }),
      asset({
        name: "Mortgage",
        type: "mortgage",
        manualValue: 2000,
        liquid: false,
        interestRate: 4,
        monthlyPayment: 900,
      }),
    ]);

    const snapshot = snapshots.takeResourceSnapshot(ws, "Before separation");
    expect(snapshot).toMatchObject({
      label: "Before separation",
      netWorth: 4000,
      liquidValue: 1000,
      lockedValue: 5000,
      householdShare: 3500,
    });
    expect(snapshot.items).toHaveLength(3);

    const cash = assets.listAssets(ws).find((row) => row.name === "Cash")!;
    assets.updateAsset(
      ws,
      cash.id,
      asset({ name: "Cash", type: "cash", manualValue: 1, ownershipSharePct: 10 }),
    );
    expect(snapshots.listResourceSnapshots(ws)[0]).toMatchObject({
      netWorth: 4000,
      householdShare: 3500,
      items: expect.arrayContaining([
        expect.objectContaining({ name: "Cash", value: 1000, ownershipSharePct: 50 }),
      ]),
    });
  });

  it("does not expose another workspace's snapshots", () => {
    const second = createWorkspace("Household second").id;
    expect(snapshots.listResourceSnapshots(second)).toEqual([]);
  });
});
