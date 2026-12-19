import { describe, expect, it, vi } from "vitest";

const users = vi.hoisted(() => ({
  currentUser: vi.fn(() => ({ isAdmin: false })),
  defaultWorkspace: vi.fn(() => 1),
  membership: vi.fn(() => null),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "3" }) }),
  headers: async () => new Headers(),
}));
vi.mock("@/server/lib/user-access", () => users);

import { pageWorkspaceId } from "@/server/v3/page-workspace";
import fs from "node:fs";
import path from "node:path";

// shortcut: a source scan, not a render; a page that reads the env var by another route slips past.
it("no v3 page picks its workspace from the environment instead of pageWorkspaceId", () => {
  const root = path.join(process.cwd(), "src/app/v3");
  const pages = fs
    .readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith("page.tsx"));
  expect(pages.length).toBeGreaterThan(0);
  for (const page of pages)
    expect(fs.readFileSync(path.join(root, page), "utf8"), page).not.toMatch(/PENNY_WORKSPACE_ID/);
});

describe("pageWorkspaceId", () => {
  it("falls back to the default workspace for a non-member", async () => {
    expect(await pageWorkspaceId()).toBe("1");
    expect(users.membership).toHaveBeenCalledWith(expect.anything(), 3);
  });
});
