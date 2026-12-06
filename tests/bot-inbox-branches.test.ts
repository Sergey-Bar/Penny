import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentExtraction, InboxDetail } from "@/lib/documents";

const mocks = vi.hoisted(() => ({
  createInbox: vi.fn(),
  getInboxDetail: vi.fn(),
  markInboxRejected: vi.fn(),
  processInboxDocument: vi.fn(),
  classifyBytes: vi.fn(),
  approveInbox: vi.fn(),
  getRemoteAccess: vi.fn(),
  getBotConfig: vi.fn(),
  getGlobalSetting: vi.fn(),
}));

vi.mock("@/server/documents/repository", () => ({
  createInbox: mocks.createInbox,
  getInboxDetail: mocks.getInboxDetail,
  markInboxRejected: mocks.markInboxRejected,
}));
vi.mock("@/server/documents/service", () => ({
  processInboxDocument: mocks.processInboxDocument,
}));
vi.mock("@/server/documents/classify", () => ({ classifyBytes: mocks.classifyBytes }));
vi.mock("@/server/documents/apply", () => ({ approveInbox: mocks.approveInbox }));
vi.mock("@/server/remote-access/config", () => ({
  getRemoteAccess: mocks.getRemoteAccess,
}));
vi.mock("@/server/bot/config", () => ({ getBotConfig: mocks.getBotConfig }));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: mocks.getGlobalSetting,
}));

import {
  inboxCallback,
  inboxCard,
  inboxListText,
  inboxMarkup,
  intakeTelegramFile,
} from "@/server/bot/inbox";

const extraction = (overrides: Record<string, unknown> = {}): DocumentExtraction =>
  ({
    kind: "receipt",
    confidence: 0.9,
    evidence: [],
    fields: {},
    warnings: [],
    needsConsent: false,
    usedAI: false,
    manual: false,
    ...overrides,
  }) as unknown as DocumentExtraction;

const detail = (overrides: Record<string, unknown> = {}): InboxDetail =>
  ({
    id: 1,
    fileName: "file.pdf",
    originalName: "doc.pdf",
    mime: "application/pdf",
    size: 4,
    kind: "statement",
    status: "needs_review",
    confidence: 0.5,
    error: null,
    createdAt: "2026-12-01",
    extraction: null,
    result: null,
    ...overrides,
  }) as unknown as InboxDetail;

const useLocale = (locale: "he" | "en") => {
  mocks.getGlobalSetting.mockImplementation((key: string) => (key === "language" ? locale : null));
};

const imageBytes = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  useLocale("en");
  mocks.getBotConfig.mockReturnValue({ token: "token", chatId: 1, username: null, code: null });
  mocks.getRemoteAccess.mockReturnValue({ host: null });
  mocks.processInboxDocument.mockResolvedValue(undefined);
  mocks.classifyBytes.mockReturnValue("receipt");
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.PENNY_PUBLIC_URL;
});

describe("inbox card branches", () => {
  const full = (evidence: DocumentExtraction["evidence"]) =>
    detail({
      kind: "mystery" as never,
      status: "mystery" as never,
      extraction: extraction({
        fields: { merchant: "Cafe", missing: null, items: 3 },
        transactions: [
          { date: "2026-01-01", description: "Shop", amount: 10, kind: "expense", confidence: 1 },
          { date: "2026-01-02", description: "Refund", amount: 4, kind: "income", confidence: 1 },
        ],
        receipt: { merchant: "Cafe", date: "2026-01-02", amount: 22, transactionId: 5 },
        pension: { products: [{}], totalSavings: 1000 },
        insurancePolicy: { name: "Life", monthlyPremium: 50 },
        taxForm: { form: "106", year: 2026 },
        warnings: ["needs_consent", "low_confidence", "third"],
        evidence,
      }),
      result: { added: 1 },
    });

  it("renders visible English amounts and every optional extraction block", () => {
    const text = inboxCard(full([{ label: "source", quote: "x".repeat(150) }]), false);
    expect(text).toContain("doc.pdf");
    expect(text).toContain("mystery");
    expect(text).toContain("merchant: Cafe");
    expect(text).toContain("2 transactions · net ₪6");
    expect(text).toContain("Cafe · Jan 2 · ₪22");
    expect(text).toContain("A matching expense was proposed");
    expect(text).toContain("1 products · total ₪1,000");
    expect(text).toContain("Life · premium ₪50");
    expect(text).toContain("Form 106 · 2026");
    expect(text).toContain("⚠️ needs consent · low confidence");
    expect(text).toContain(`<i>source: ${"x".repeat(100)}</i>`);
    expect(text).toContain("<b>Approved</b>");
  });

  it("hides amounts and omits a missing evidence quote", () => {
    const text = inboxCard(full([{ label: "source" }]), true);
    expect(text).toContain("2 transactions · net •••");
    expect(text).toContain("Cafe · Jan 2 · •••");
    expect(text).toContain("1 products · total •••");
    expect(text).toContain("Life · premium •••");
    expect(text).toContain("<i>source</i>");
    expect(text).not.toContain("₪22");
  });

  it("offers approve, reject, AI extraction and edit actions", () => {
    expect(
      inboxMarkup(detail({ extraction: extraction({ needsConsent: true }) }), "en").inline_keyboard,
    ).toHaveLength(3);
    const settled = inboxMarkup(
      detail({ status: "approved", extraction: extraction({ needsConsent: true }) }),
      "en",
    );
    expect(settled.inline_keyboard.flat()).toEqual([
      expect.objectContaining({ callback_data: "d1:x:1" }),
      expect.objectContaining({ callback_data: "d1:e:1" }),
    ]);
    const rejected = inboxMarkup(detail({ status: "rejected" }), "he");
    expect(rejected.inline_keyboard).toHaveLength(1);
  });

  it("says there is no extraction yet and falls back for unknown list rows", () => {
    expect(inboxCard(detail(), false)).toContain("No extraction yet");
    expect(
      inboxListText(1, [
        {
          id: 1,
          fileName: "f",
          originalName: "<name>",
          mime: "text/csv",
          size: 1,
          kind: "mystery",
          status: "pending",
          confidence: null,
          error: null,
          createdAt: "2026-12-01",
        },
      ] as never),
    ).toContain("• &lt;name&gt; · mystery · —");
  });
});

describe("inbox callbacks", () => {
  it("builds app links from the configured URL, remote host and local fallback", async () => {
    mocks.getInboxDetail.mockReturnValue(detail());
    process.env.PENNY_PUBLIC_URL = "https://penny.example/";
    expect((await inboxCallback(1, "d1:e:1"))?.text).toContain(
      'href="https://penny.example/inbox?id=1"',
    );

    delete process.env.PENNY_PUBLIC_URL;
    mocks.getRemoteAccess.mockReturnValue({ host: "tail.example/" });
    expect((await inboxCallback(1, "d1:e:1"))?.text).toContain(
      'href="https://tail.example/inbox?id=1"',
    );

    mocks.getRemoteAccess.mockReturnValue({ host: null });
    expect((await inboxCallback(1, "d1:e:1"))?.text).toContain("npm run dev");
  });

  it("answers unknown, expired and missing documents calmly", async () => {
    mocks.getInboxDetail.mockReturnValue(null);
    expect((await inboxCallback(1, "d1:e:7"))?.text).toContain("not found");
    expect((await inboxCallback(1, "d1:a:not-a-number"))?.text).toContain("Expired");
    expect((await inboxCallback(1, "d1:a:-1"))?.text).toContain("Expired");
    mocks.getInboxDetail.mockReturnValue(detail());
    expect((await inboxCallback(1, "d1:z:1"))?.text).toContain("Expired");
  });

  it("rejects a document without writing data", async () => {
    mocks.getInboxDetail.mockReturnValue(detail());
    mocks.markInboxRejected.mockReturnValue(true);
    expect((await inboxCallback(1, "d1:r:1"))?.text).toContain("Rejected");
    expect(mocks.markInboxRejected).toHaveBeenCalledWith(1, 1);
  });

  it("re-extracts and reports a missing document afterwards", async () => {
    mocks.getInboxDetail.mockReturnValueOnce(detail()).mockReturnValueOnce(null);
    expect((await inboxCallback(1, "d1:x:1"))?.text).toContain("not found");
    expect(mocks.processInboxDocument).toHaveBeenCalledWith(1, 1, {
      consent: true,
      force: true,
    });
  });

  it("approves, reports a missing card, and surfaces approval errors", async () => {
    mocks.getInboxDetail.mockReturnValue(detail());
    mocks.approveInbox.mockReturnValue({});

    mocks.getInboxDetail.mockReturnValueOnce(detail()).mockReturnValueOnce(null);
    const approved = await inboxCallback(1, "d1:a:1");
    expect(approved?.text).toContain("Approved and written");
    expect(approved?.markup).toBeUndefined();

    mocks.getInboxDetail.mockReturnValue(detail());
    mocks.approveInbox.mockImplementation(() => {
      throw new Error("<bad>");
    });
    expect((await inboxCallback(1, "d1:a:1"))?.text).toContain("&lt;bad&gt;");

    mocks.approveInbox.mockImplementation(() => {
      throw "plain";
    });
    expect((await inboxCallback(1, "d1:a:1"))?.text).toContain("error");
  });
});

describe("Telegram intake branches", () => {
  const context = (message: unknown, options: { deleteMessage?: () => Promise<void> } = {}) =>
    ({
      message,
      api: { getFile: vi.fn().mockResolvedValue({ file_path: "path" }) },
      deleteMessage: vi.fn(options.deleteMessage ?? (async () => undefined)),
    }) as never;

  it("returns null without a message or a downloadable file", async () => {
    expect(await intakeTelegramFile({} as never, 1)).toBeNull();
    expect(await intakeTelegramFile(context({}) as never, 1)).toBeNull();
    expect(await intakeTelegramFile(context({ photo: [] }) as never, 1)).toBeNull();
  });

  it("refuses an oversized document before downloading", async () => {
    const card = await intakeTelegramFile(
      context({
        message_id: 1,
        document: { file_id: "x", file_size: 11 * 1024 * 1024, mime_type: "application/pdf" },
      }),
      1,
    );
    expect(card?.text).toContain("larger than 10MB");
  });

  it("returns null when no bot token is configured", async () => {
    mocks.getBotConfig.mockReturnValue({ token: null, chatId: null, username: null, code: null });
    expect(
      await intakeTelegramFile(
        context({ message_id: 1, document: { file_id: "x", file_size: 5 } }),
        1,
      ),
    ).toBeNull();
    expect(
      await intakeTelegramFile(context({ message_id: 2, document: { file_id: "y" } }), 1),
    ).toBeNull();
  });

  it("defaults a document with no name or MIME type to an unsupported binary", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(imageBytes(), { status: 200 })),
    );
    const card = await intakeTelegramFile(
      context({ message_id: 1, document: { file_id: "x", file_size: 4 } }),
      1,
    );
    expect(card?.text).toContain("not supported");
    expect(mocks.createInbox).not.toHaveBeenCalled();
  });

  it("reports a missing file path and a failed download", async () => {
    const noPath = context({ message_id: 1, document: { file_id: "x", file_size: 5 } });
    (noPath as { api: { getFile: ReturnType<typeof vi.fn> } }).api.getFile.mockResolvedValue({});
    expect((await intakeTelegramFile(noPath, 1))?.text).toContain("Could not download");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    expect(
      (
        await intakeTelegramFile(
          context({ message_id: 1, document: { file_id: "x", file_size: 5 } }),
          1,
        )
      )?.text,
    ).toContain("Could not download");
  });

  it("rejects an empty download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(0), { status: 200 })),
    );
    expect(
      (
        await intakeTelegramFile(
          context({ message_id: 1, document: { file_id: "x", file_size: 5 } }),
          1,
        )
      )?.text,
    ).toContain("empty or too large");
  });

  it("stores a photo, names it, and warns when the chat copy cannot be deleted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(imageBytes(), { status: 200 })),
    );
    mocks.createInbox.mockReturnValue({ document: { id: 9 }, duplicate: false });
    mocks.getInboxDetail.mockReturnValue(detail({ originalName: "photo-7.jpg" }));

    const card = await intakeTelegramFile(
      context(
        { message_id: 7, photo: [{ file_id: "photo", file_size: imageBytes().length }] },
        {
          deleteMessage: async () => {
            throw new Error("forbidden");
          },
        },
      ),
      1,
    );
    expect(mocks.createInbox).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        originalName: "photo-7.jpg",
        mime: "image/jpeg",
      }),
    );
    expect(card?.text).toContain("Could not delete the file from the chat");
    expect(card?.text).toContain("photo-7.jpg");
    expect(mocks.processInboxDocument).toHaveBeenCalledWith(1, 9);
  });

  it("refuses an unsupported MIME type", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(imageBytes(), { status: 200 })),
    );
    const card = await intakeTelegramFile(
      context({
        message_id: 1,
        document: { file_id: "x", file_size: 4, file_name: "a.zip", mime_type: "application/zip" },
      }),
      1,
    );
    expect(card?.text).toContain("not supported");
  });

  it("handles a duplicate with and without a stored detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(imageBytes(), { status: 200 })),
    );
    mocks.createInbox.mockReturnValue({ document: { id: 9 }, duplicate: true });

    mocks.getInboxDetail.mockReturnValue(null);
    const bare = await intakeTelegramFile(
      context({ message_id: 1, document: { file_id: "x", file_size: 4, mime_type: "image/png" } }),
      1,
    );
    expect(bare?.text).toContain("already received");
    expect(bare?.markup).toBeUndefined();

    mocks.getInboxDetail.mockReturnValue(detail({ originalName: "again.png" }));
    const withCard = await intakeTelegramFile(
      context({ message_id: 2, document: { file_id: "y", file_size: 4, mime_type: "image/png" } }),
      1,
    );
    expect(withCard?.text).toContain("again.png");
    expect(withCard?.markup).toBeTruthy();
  });

  it("returns just the storage warning when the stored document disappears", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(imageBytes(), { status: 200 })),
    );
    mocks.createInbox.mockReturnValue({ document: { id: 9 }, duplicate: false });
    mocks.getInboxDetail.mockReturnValue(null);
    const card = await intakeTelegramFile(
      context({ message_id: 1, document: { file_id: "x", file_size: 4, mime_type: "image/png" } }),
      1,
    );
    expect(card?.text).toContain("removed from the chat");
  });
});
