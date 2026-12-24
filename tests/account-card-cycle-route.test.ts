import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

it("saves a card cycle and refuses values that only coerce to a number", async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-card-cycle-"));
  const { resolveAccount } = await import("@/server/db/queries/accounts");
  const { PATCH } = await import("@/app/api/accounts/[id]/route");
  const { id } = resolveAccount(1, {
    provider: "visa",
    kind: "card",
    number: "cycle",
    label: "Card",
    create: true,
  } as never)!.account;
  const patch = (body: unknown) =>
    PATCH(
      new Request(`http://127.0.0.1/api/accounts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );
  const saved = await patch({ cardChargeDay: 10, cardPostingDays: 2 });
  expect(await saved.json()).toMatchObject({ cardChargeDay: 10, cardPostingDays: 2 });
  for (const body of [
    { cardChargeDay: true },
    { cardChargeDay: 29 },
    { cardPostingDays: null },
    { cardPostingDays: 31 },
  ])
    expect((await patch(body)).status, JSON.stringify(body)).toBe(400);
  expect(await (await patch({ cardChargeDay: null })).json()).toMatchObject({
    cardChargeDay: null,
    cardPostingDays: 2,
  });
});
