import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "./helpers";
import { SidebarProvider } from "@/components/ui/sidebar";
import { A11yProvider } from "@/components/a11y/a11y-menu";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => vi.unstubAllGlobals());

describe("WorkspaceSwitcher", () => {
  // The community label sat outside a menu group, which made the whole page crash on opening.
  it("opens the profile menu with settings and the community links", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([])),
    );
    renderWithQuery(
      <A11yProvider>
        <SidebarProvider>
          <WorkspaceSwitcher onSettings={vi.fn()} />
        </SidebarProvider>
      </A11yProvider>,
    );
    fireEvent.click(document.querySelector('[data-slot="dropdown-menu-trigger"]')!);
    expect((await screen.findAllByRole("menuitem")).length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole("group")).toBeVisible();
  });
});
