import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BottomBar } from "@/components/layout/bottom-bar";
import { StudioProvider } from "@/components/studio-provider";
import en from "@/i18n/messages/en.json";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const push = vi.fn();
// The real English copy: the rows are matched against what is typed.
vi.mock("next-intl", async () => {
  const messages = (await import("@/i18n/messages/en.json")).default;
  const read = (path: string) =>
    path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], messages);
  return {
    useLocale: () => "en",
    useMessages: () => messages,
    useTranslations: (ns: string) =>
      Object.assign(
        (key: string, values: Record<string, unknown> = {}) =>
          String(read(`${ns}.${key}`)).replace(/\{(\w+)\}/g, (_, k: string) => String(values[k])),
        { raw: (key: string) => read(`${ns}.${key}`), has: () => true },
      ),
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/budget",
  useSearchParams: () => new URLSearchParams(),
}));

function mount({ demo = false } = {}) {
  const asked: string[] = [];
  stubFetch((input, init) => {
    const url = String(input);
    if (url.includes("/api/ask")) {
      asked.push((JSON.parse(String(init?.body)) as { question: string }).question);
      return jsonResponse({ source: "rules", sentence: "You spent 120.", numbers: [], rows: [] });
    }
    if (url.includes("/api/pip/status")) return jsonResponse({ enabled: false, model: null });
    if (url.includes("/api/demo")) return jsonResponse({ active: demo, profiles: [] });
    return jsonResponse({});
  });
  renderWithQuery(
    <StudioProvider>
      <BottomBar />
    </StudioProvider>,
  );
  return asked;
}
const field = () => screen.getByRole("textbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const enter = (init = {}) => fireEvent.keyDown(field(), { key: "Enter", ...init });

beforeEach(() => {
  // The stale-bank toast is not under test.
  sessionStorage.setItem("penny-stale-nudged", "1");
});

describe("BottomBar", () => {
  it("answers a question above the bar and keeps the chat going", async () => {
    const asked = mount();
    type("How much did I spend on food?");
    enter();
    expect(await screen.findByText("You spent 120.")).toBeInTheDocument();
    // In a chat a word is a follow-up, not a page to jump to.
    type("Budget");
    enter();
    await waitFor(() => expect(asked).toEqual(["How much did I spend on food?", "Budget"]));
    expect(push).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByText("You spent 120.")).toBeNull();
  });

  it("jumps to the page that matches, and offers the words as a question under it", () => {
    mount();
    type("Budget");
    const rows = screen.getAllByRole("option");
    expect(rows[0]).toHaveTextContent("Budget");
    expect(rows[1]).toHaveTextContent("Ask: Budget");
    enter();
    expect(push).toHaveBeenCalledWith("/budget");
    expect(field()).toHaveValue("");
  });

  it("lists actions only after a slash, and starts a new line on Shift+Enter", () => {
    mount();
    type("/add tr");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    enter({ shiftKey: true });
    expect(push).not.toHaveBeenCalled();
    enter();
    expect(push).toHaveBeenCalledWith("/transactions?add=1");
  });

  it("says dictation is on its way instead of recording", () => {
    mount();
    expect(screen.getByRole("button", { name: en.bottomBar.dictateSoon })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("offers search only in the demo, which refuses questions and changes", async () => {
    mount({ demo: true });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: en.topBar.addMenu })).toBeNull(),
    );
    act(() => type("How much did I spend on food?"));
    expect(screen.queryByRole("option")).toBeNull();
  });
});
