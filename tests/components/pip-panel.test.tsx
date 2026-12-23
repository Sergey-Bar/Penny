import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PipPanel } from "@/components/pip/pip-panel";
import { jsonResponse, stubFetch } from "./helpers";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => Object.assign((key: string) => key, { raw: () => [] }),
}));

function stub(enabled: boolean) {
  const sent: string[] = [];
  stubFetch((input, init) => {
    const url = String(input);
    if (url.includes("/api/pip/status"))
      return jsonResponse({ enabled, provider: null, consent: [], scopes: [] });
    if (url.includes("/api/pip/chat")) {
      sent.push((JSON.parse(String(init?.body)) as { message: string }).message);
      return new Response(new ReadableStream()); // an answer still being written
    }
    if (url.includes("/api/pip/memory")) return jsonResponse({ memory: [] });
    if (url.includes("/api/pip/briefing")) return jsonResponse({ items: [] });
    return jsonResponse({ tools: [] });
  });
  return { sent };
}

describe("PipPanel driven by the bottom bar", () => {
  it("sends each request once, reports busy from the start, and draws no field of its own", async () => {
    const { sent } = stub(true);
    const onBusy = vi.fn();
    const view = render(<PipPanel request={{ id: 1, text: "First" }} onBusy={onBusy} />);
    // The request waits for the status, so the bar must already be held.
    expect(onBusy).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(sent).toEqual(["First"]));
    expect(onBusy).toHaveBeenLastCalledWith(true);
    view.rerender(<PipPanel request={{ id: 1, text: "First" }} onBusy={onBusy} />);
    expect(sent).toEqual(["First"]);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("can be closed when the assistant is off", async () => {
    const { sent } = stub(false);
    const onClose = vi.fn();
    render(<PipPanel request={{ id: 1, text: "First" }} onClose={onClose} />);
    (await screen.findByRole("button")).click();
    expect(onClose).toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});
