import { setImmediate } from "node:timers/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as core from "@/lib/api/core";
import { pullOllamaModel, type PullEvent } from "@/lib/api/settings";
import { startSync, type SyncProgressEvent } from "@/lib/api/sync";

const encoder = new TextEncoder();

afterEach(() => {
  vi.restoreAllMocks();
});

function respondWith(...chunks: Uint8Array[]) {
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  vi.spyOn(core, "rawFetch").mockResolvedValueOnce(new Response(stream));
}

async function sync(...chunks: Uint8Array[]) {
  respondWith(...chunks);
  const events: SyncProgressEvent[] = [];
  startSync(undefined, (event) => events.push(event));
  // Let all prequeued reads, including EOF, finish before checking for extra events.
  await setImmediate();
  return events;
}

describe("sync event boundaries", () => {
  const body = encoder.encode(
    'event: provider-start\ndata: {"provider":"בדיקה"}\n\nevent: complete\ndata: {"added":2}\n\n',
  );
  const expected = [
    { type: "provider-start", data: { provider: "בדיקה" } },
    { type: "complete", data: { added: 2 } },
  ];

  it("delivers multiple events in one read", async () => {
    expect(await sync(body)).toEqual(expected);
  });

  it("delivers the same events at every byte split, including inside UTF-8", async () => {
    for (let i = 1; i < body.length; i++) {
      expect(await sync(body.subarray(0, i), body.subarray(i)), `split at byte ${i}`).toEqual(
        expected,
      );
    }
  });

  it("does not report a lost stream when completion spans reads", async () => {
    const events = await sync(encoder.encode("event: complete\n"), encoder.encode("data: {}\n\n"));
    expect(events).toEqual([{ type: "complete", data: {} }]);
  });

  it("keeps a split server error instead of reporting a lost stream", async () => {
    const events = await sync(
      encoder.encode("event: error\n"),
      encoder.encode('data: {"message":"busy"}\n\n'),
    );
    expect(events).toEqual([{ type: "error", data: { message: "busy" } }]);
  });

  it.each(["\n", "\r\n"])("discards a name at a blank line with %j endings", async (eol) => {
    const body = ["event: complete", "", "data: {}", "", ""].join(eol);
    expect(await sync(encoder.encode(body))).toEqual([
      { type: "error", data: { message: core.ERRORS[core.uiLang()].streamLost } },
    ]);
  });

  it("reports early EOF when the terminal payload is truncated", async () => {
    expect(await sync(encoder.encode("event: complete\ndata: {"))).toEqual([
      { type: "error", data: { message: core.ERRORS[core.uiLang()].streamLost } },
    ]);
  });
});

it("keeps model pull progress and completion across reads", async () => {
  respondWith(
    encoder.encode("event: progress\n"),
    encoder.encode('data: {"status":"pulling"}\n\nevent: complete\n'),
    encoder.encode('data: {"status":"success"}\n\n'),
  );
  const events: PullEvent[] = [];
  pullOllamaModel("synthetic", undefined, (event) => events.push(event));
  await setImmediate();
  expect(events).toEqual([
    { type: "progress", data: { status: "pulling" } },
    { type: "complete", data: { status: "success" } },
  ]);
});
