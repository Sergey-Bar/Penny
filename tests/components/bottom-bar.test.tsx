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

function mount({
  demo = false,
  statuses = [Promise.resolve({ enabled: false })] as Promise<object>[],
} = {}) {
  const asked: string[] = [];
  stubFetch(async (input, init) => {
    const url = String(input);
    if (url.includes("/api/ask")) {
      const { question } = JSON.parse(String(init?.body)) as { question: string };
      asked.push(question);
      const sentence = `Answer to ${question}`;
      return jsonResponse({ source: "rules", sentence, numbers: [], rows: [] });
    }
    if (url.includes("/api/pip/status"))
      // One answer per caller (the bar, then the panel); the last one repeats.
      return jsonResponse(await (statuses.length > 1 ? statuses.shift() : statuses[0]));
    if (url.includes("/api/pip/chat")) {
      asked.push(`pip: ${(JSON.parse(String(init?.body)) as { message: string }).message}`);
      return new Response("");
    }
    if (url.includes("/api/pip/briefing")) return jsonResponse({ items: [] });
    if (url.includes("/api/pip/what-sees")) return jsonResponse({ tools: [] });
    if (url.includes("/api/pip/memory")) return jsonResponse({ memory: [] });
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
    const first = "Answer to How much did I spend on food?";
    expect(await screen.findByText(first)).toBeInTheDocument();
    // In a chat a word is a follow-up, not a page to jump to.
    type("Budget");
    enter();
    expect(await screen.findByText("Answer to Budget")).toBeInTheDocument();
    expect(screen.getByText(first)).toBeInTheDocument();
    expect(asked).toEqual(["How much did I spend on food?", "Budget"]);
    expect(push).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(screen.queryByText(first)).toBeNull();
  });

  it("waits to learn whether the assistant is on before sending a question anywhere", async () => {
    let answer = (_: object) => {};
    const asked = mount({ statuses: [new Promise<object>((resolve) => (answer = resolve))] });
    type("How much did I spend on food?");
    enter();
    enter();
    await act(() => Promise.resolve());
    expect(asked).toEqual([]);
    expect(field()).toHaveValue("How much did I spend on food?");
    await act(async () => answer({ enabled: true }));
    await waitFor(() => expect(asked).toEqual(["pip: How much did I spend on food?"]));
  });

  it("keeps a second question back until the panel has sent the first", async () => {
    let answer = (_: object) => {};
    const panel = new Promise<object>((resolve) => (answer = resolve));
    const asked = mount({ statuses: [Promise.resolve({ enabled: true }), panel] });
    // The bar knows the assistant is on; the panel it opens is still loading its own status.
    await screen.findByText(en.bottomBar.connectAi);
    type("First question?");
    enter();
    await waitFor(() => expect(field()).toHaveValue(""));
    type("Second question?");
    enter();
    await act(() => Promise.resolve());
    expect(asked).toEqual([]);
    expect(field()).toHaveValue("Second question?");
    await act(async () => answer({ enabled: true }));
    await waitFor(() => expect(asked).toEqual(["pip: First question?"]));
  });

  it("opens the page behind each + item", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: en.topBar.addMenu }));
    fireEvent.click(await screen.findByRole("menuitem", { name: en.topBar.importFile }));
    expect(push).toHaveBeenCalledWith("/settings/connections?tab=import");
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
