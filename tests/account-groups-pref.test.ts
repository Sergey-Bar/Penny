import { expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: { queryFn: () => unknown }) => {
    void options.queryFn();
    return { data: saved.data };
  },
}));
vi.mock("@/lib/preference-sync", () => ({ loadPreference: vi.fn() }));

import { useAccountGroupsPref } from "@/lib/use-account-groups-pref";
import { ACCOUNT_GROUPS } from "@/lib/account-groups";

it("drops anything in the saved account groups that the app does not know", () => {
  const group = ACCOUNT_GROUPS[0];
  expect(useAccountGroupsPref()).toEqual({ hidden: [], moves: {} });
  saved.data = { hidden: "all", moves: 5 };
  expect(useAccountGroupsPref()).toEqual({ hidden: [], moves: {} });
  saved.data = { hidden: [group, "nope"], moves: { 3: group, 4: "nope", x: group } };
  expect(useAccountGroupsPref()).toEqual({ hidden: [group], moves: { 3: group } });
});
