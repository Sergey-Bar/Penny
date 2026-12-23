import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SectionTabs } from "@/components/layout/section-tabs";
import { NAVIGATION_GROUPS } from "@/lib/navigation";

const at = vi.hoisted(() => ({ path: "/", query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => at.path,
  useSearchParams: () => new URLSearchParams(at.query),
}));

const hrefs = () => screen.getAllByRole("link").map((a) => a.getAttribute("href"));

describe("SectionTabs", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    at.query = "";
  });

  it("links every page of an area from each of its pages: the side menu no longer does", () => {
    for (const group of NAVIGATION_GROUPS.filter((g) => g.items.length > 1)) {
      for (const page of group.items) {
        at.path = page.href.split("?")[0];
        const { unmount } = render(<SectionTabs />);
        const shown = hrefs().map((h) => h!.split("?")[0]);
        for (const item of group.items) expect(shown).toContain(item.href.split("?")[0]);
        expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
        unmount();
      }
    }
  });

  it("keeps the overview's two views as tabs of their own", () => {
    at.path = "/overview";
    at.query = "tab=ahead";
    render(<SectionTabs />);
    expect(document.querySelector('[aria-current="page"]')).toHaveAttribute(
      "href",
      "/overview?tab=ahead",
    );
  });

  it("adds a quieter page as a tab only while it is open", () => {
    at.path = "/debt";
    const { unmount } = render(<SectionTabs />);
    expect(document.querySelector('[aria-current="page"]')).toHaveAttribute("href", "/debt");
    unmount();
    at.path = "/investments";
    render(<SectionTabs />);
    expect(hrefs()).not.toContain("/debt");
  });

  it("shows nothing on Home", () => {
    at.path = "/";
    const { container } = render(<SectionTabs />);
    expect(container).toBeEmptyDOMElement();
  });
});
