import { describe, it, expect, beforeEach } from "vitest";

import { getDb } from "@/server/db";
import { setWorkspaceSetting } from "@/server/db/queries/settings";
import {
  getBankCredentialMeta,
  saveBankCredentials,
  setCredentialShare,
} from "@/server/db/queries/bank-credentials";
import { canManageCredential, canSeeCredential } from "@/server/lib/credential-access";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

function seedHousehold(): void {
  setWorkspaceSetting(
    workspaceId(),
    "household",
    JSON.stringify({
      members: [
        { id: "dana", name: "Dana", role: "me", birthYear: null },
        { id: "omri", name: "Omri", role: "partner", birthYear: null },
      ],
    }),
  );
}

function save(ownerProfileId?: string | null): number {
  return saveBankCredentials(
    workspaceId(),
    "hapoalim",
    { password: "secret" },
    ownerProfileId === undefined ? {} : { ownerProfileId },
  );
}

describe("credential ownership and shares", () => {
  beforeEach(seedHousehold);

  it("keeps a legacy row workspace-owned and shared", () => {
    const meta = getBankCredentialMeta(workspaceId(), save())!;
    expect(meta.ownerProfileId).toBeNull();
    expect(meta.visibility).toBe("shared");
  });

  it("gives a new credential to its owner as private, and ignores an unknown owner", () => {
    const owned = getBankCredentialMeta(workspaceId(), save("dana"))!;
    expect(owned.ownerProfileId).toBe("dana");
    expect(owned.visibility).toBe("private");

    const unknown = getBankCredentialMeta(workspaceId(), save("nobody"))!;
    expect(unknown.ownerProfileId).toBeNull();
    expect(unknown.visibility).toBe("shared");
  });

  it("changes the explicit share without losing the owner", () => {
    const id = save("dana");
    setCredentialShare(workspaceId(), id, { visibility: "shared" });
    let meta = getBankCredentialMeta(workspaceId(), id)!;
    expect(meta.visibility).toBe("shared");
    expect(meta.ownerProfileId).toBe("dana");

    setCredentialShare(workspaceId(), id, { ownerProfileId: "omri" });
    meta = getBankCredentialMeta(workspaceId(), id)!;
    expect(meta.ownerProfileId).toBe("omri");
    expect(meta.visibility).toBe("shared");
  });

  it("hides another member's private credential and shows shared, legacy and own", () => {
    const legacy = getBankCredentialMeta(workspaceId(), save())!;
    const danaPrivate = getBankCredentialMeta(workspaceId(), save("dana"))!;
    const omriPrivate = getBankCredentialMeta(workspaceId(), save("omri"))!;

    const dana = { memberId: "dana", isAdmin: false };
    expect(canSeeCredential(dana, danaPrivate)).toBe(true);
    expect(canSeeCredential(dana, legacy)).toBe(true);
    expect(canSeeCredential(dana, omriPrivate)).toBe(false);

    expect(canManageCredential(dana, danaPrivate)).toBe(true);
    expect(canManageCredential(dana, omriPrivate)).toBe(false);

    const admin = { memberId: null, isAdmin: true };
    expect(canSeeCredential(admin, omriPrivate)).toBe(true);
    expect(canManageCredential(admin, omriPrivate)).toBe(true);
  });
});
