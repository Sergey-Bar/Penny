import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PipPanel } from "@/components/pip/pip-panel";
import { jsonResponse, stubFetch } from "./helpers";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => Object.assign((key: string) => key, { raw: () => [] }),
}));

function stub(enabled: boolean) {
  const sent: string[] = [];
  let stream: ReadableStreamDefaultController<Uint8Array>;
  stubFetch((input, init) => {
    const url = String(input);
    if (url.includes("/api/pip/status"))
      return jsonResponse({ enabled, provider: null, consent: [], scopes: [] });
    if (url.includes("/api/pip/chat")) {
      sent.push((JSON.parse(String(init?.body)) as { message: string }).message);
      return new Response(new ReadableStream({ start: (c) => void (stream = c) }));
    }
    if (url.includes("/api/pip/memory")) return jsonResponse({ memory: [] });
    if (url.includes("/api/pip/briefing")) return jsonResponse({ items: [] });
    return jsonResponse({ tools: [] });
  });
  /** Ends the open answer: complete when there is text, cut off when there is none. */
  const finish = (content?: string) =>
    act(async () => {
      const reply = { threadId: 1, messageId: sent.length, content, evidence: [], toolCalls: [] };
      if (content)
        stream.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ type: "done", reply })}\n\n`),
        );
      stream.close();
    });
  return { sent, finish };
}

describe("PipPanel driven by the bottom bar", () => {
  it("sends each request once, reports busy from the start, and draws no field of its own", async () => {
    const { sent, finish } = stub(true);
    const onBusy = vi.fn();
    const view = render(<PipPanel request={{ id: 1, text: "First" }} onBusy={onBusy} />);
    // The request waits for the status, so the bar must already be held.
    expect(onBusy).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(sent).toEqual(["First"]));
    await waitFor(() => expect(onBusy).toHaveBeenLastCalledWith(true));
    view.rerender(<PipPanel request={{ id: 1, text: "First" }} onBusy={onBusy} />);
    expect(sent).toEqual(["First"]);
    expect(screen.queryByRole("textbox")).toBeNull();

    await finish("Answer one");
    expect(await screen.findByText("Answer one")).toBeInTheDocument();
    await waitFor(() => expect(onBusy).toHaveBeenLastCalledWith(false));
    view.rerender(<PipPanel request={{ id: 2, text: "Second" }} onBusy={onBusy} />);
    await waitFor(() => expect(sent).toEqual(["First", "Second"]));
    await finish("Answer two");
    expect(await screen.findByText("Answer two")).toBeInTheDocument();
    expect(sent).toEqual(["First", "Second"]);
  });

  it("frees the bar and says so when the answer is cut off", async () => {
    const { sent, finish } = stub(true);
    const onBusy = vi.fn();
    render(<PipPanel request={{ id: 1, text: "First" }} onBusy={onBusy} />);
    await waitFor(() => expect(sent).toEqual(["First"]));
    await finish();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await waitFor(() => expect(onBusy).toHaveBeenLastCalledWith(false));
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
