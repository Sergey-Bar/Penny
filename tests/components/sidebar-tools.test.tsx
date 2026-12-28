import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { renderWithQuery, stubFetch, jsonResponse } from "./helpers";

vi.mock("@/components/layout/workspace-switcher", () => ({ WorkspaceSwitcher: () => null }));
vi.mock("@/hooks/use-plan", () => ({ usePlan: () => ({ plan: { wheelPaging: false } }) }));

it("offers All tools on desktop without needing search or a pending alert", () => {
  stubFetch(() => jsonResponse({ sync: { active: false } }));
  renderWithQuery(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
  );
  expect(screen.getByRole("link", { name: "navGroups.pages.more" })).toHaveAttribute(
    "href",
    "/more",
  );
});
