import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ImportWorkbench } from "@/components/import/import-workbench";
import type { ImportDraftRow, ImportSummary } from "@/lib/import/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const account = {
  id: 1,
  provider: "file",
  kind: "bank" as const,
  number: "1234",
  label: "Checking",
  currency: "ILS",
};

const visa = {
  id: 2,
  provider: "file",
  kind: "card" as const,
  number: "9999",
  label: "Visa",
  currency: "ILS",
};

const draft: ImportDraftRow = {
  rowIndex: 0,
  include: true,
  date: "2026-01-01",
  processedDate: null,
  description: "Coffee",
  amount: "-12",
  kind: "expense",
  accountId: 1,
  accountRaw: "",
  categoryId: 2,
  categoryName: "Food",
  categoryRaw: null,
  tags: [],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: null,
  originalCurrency: null,
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  sourceRef: "row-1",
};

const previewSummary: ImportSummary = {
  ready: 1,
  duplicates: 0,
  possibleDuplicates: 0,
  errors: 0,
  skipped: 0,
  needsReview: 0,
  autoCategorized: 0,
  expenses: 1,
  income: 0,
  transfers: 0,
  net: -12,
  byAccount: [{ accountId: 1, count: 1, net: -12 }],
};

const previewResult = {
  rows: [
    {
      rowIndex: 0,
      status: "valid",
      code: null,
      kind: "expense",
      kindSource: "user",
      categoryId: 2,
      categorySource: "user",
      confidence: 1,
      reasons: [],
    },
  ],
  summary: previewSummary,
};

const parseResult = {
  parseId: "p1",
  format: "csv",
  file: { name: "statement.csv", sha256: "abc", size: 100 },
  sheetName: "Sheet1",
  sheets: [
    { name: "Sheet1", hidden: false },
    { name: "Other", hidden: false },
  ],
  header: { row: 0, cells: ["Date", "Description", "Amount"] },
  mapping: {
    date: 0,
    processedDate: null,
    description: 1,
    amount: 2,
    debit: null,
    credit: null,
    kind: null,
    memo: null,
    balance: null,
    originalAmount: null,
    originalCurrency: null,
    installmentNumber: null,
    installmentTotal: null,
    identifier: null,
    accountRaw: null,
    categoryRaw: null,
    status: null,
  },
  signConvention: "bankSigned" as const,
  dateOrder: "dmy" as const,
  account,
  accountHint: null,
  balance: null,
  rows: { total: 1, offset: 0, limit: 1000, page: [draft] },
  warnings: [{ code: "dateAmbiguous" }],
};

function parseWith(overrides: Record<string, unknown>) {
  return { ...parseResult, ...overrides };
}

function workbenchFetch(
  options: {
    accounts?: unknown[];
    batches?: unknown[] | (() => Response | Promise<Response>);
    pendingFiles?: unknown[];
    members?: unknown[] | null;
    parse?: () => Response | Promise<Response>;
    save?: () => Response | Promise<Response>;
    preview?: () => Response | Promise<Response>;
    accountsPost?: () => Response | Promise<Response>;
    parsePage?: () => Response | Promise<Response>;
    batchDelete?: () => Response | Promise<Response>;
    document?: () => Response | Promise<Response>;
    sheet?: () => Response | Promise<Response>;
  } = {},
) {
  return stubFetch((input, init) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.startsWith("/api/import/accounts")) {
      if (method === "POST")
        return options.accountsPost ? options.accountsPost() : jsonResponse({ account });
      return jsonResponse({ accounts: options.accounts ?? [account] });
    }
    if (url.startsWith("/api/import/sheet")) {
      if (options.sheet) return options.sheet();
      return jsonResponse({
        accounts: [],
        categories: [{ id: 2, name: "Food", kind: "expense", color: "#f00" }],
        members: options.members === undefined ? [] : options.members,
      });
    }
    if (url.startsWith("/api/import/batches")) {
      if (typeof options.batches === "function") return options.batches();
      return jsonResponse({ batches: options.batches ?? [] });
    }
    if (url.startsWith("/api/import/pending")) {
      if (method === "POST") return options.parse ? options.parse() : jsonResponse(parseResult);
      return jsonResponse({ files: options.pendingFiles ?? [] });
    }
    if (url.startsWith("/api/import/parse/") && method === "GET")
      return options.parsePage ? options.parsePage() : jsonResponse({ rows: { page: [] } });
    if (url.startsWith("/api/import/parse") && method === "POST")
      return options.parse ? options.parse() : jsonResponse(parseResult);
    if (url.startsWith("/api/import/preview"))
      return options.preview ? options.preview() : jsonResponse(previewResult);
    if (url.startsWith("/api/import/save")) {
      if (options.save) return options.save();
      return jsonResponse({ batchId: 5, added: 1, duplicates: 0 });
    }
    if (url.startsWith("/api/import/document")) {
      if (options.document) return options.document();
      return jsonResponse({
        rows: [{ date: "2026-01-01", description: "Doc coffee", amount: -20 }],
      });
    }
    if (url.startsWith("/api/import/batch/") || url.startsWith("/api/import/group/")) {
      if (options.batchDelete) return options.batchDelete();
      return jsonResponse({ removed: 1 });
    }
    return jsonResponse({});
  });
}

async function pasteStatement(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText("importV2.source.title");
  await user.click(screen.getByRole("button", { name: /importV2.source.paste/ }));
  await user.type(
    screen.getByPlaceholderText("importV2.source.pastePlaceholder"),
    "date\tdescription\tamount\n2026-01-01\tCoffee\t-12",
  );
  await user.click(screen.getByRole("button", { name: "importV2.source.continue" }));
}

describe("ImportWorkbench", () => {
  it("offers file and paste sources without an account or a previous import", async () => {
    workbenchFetch();
    renderWithQuery(<ImportWorkbench />);

    expect(await screen.findByText("importV2.source.title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /importV2.source.paste/ })).toBeInTheDocument();
    expect(await screen.findByText("importV2.history.empty")).toBeInTheDocument();
  });

  it("sends pasted text to the parse endpoint from the paste tab", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch({ parse: () => new Promise<Response>(() => {}) });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/parse",
        expect.objectContaining({ method: "POST" }),
      ),
    );
  });

  it("parses a pasted sheet into the grid, previews it, saves it and undoes the batch", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch();
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByText("importV2.mapping.reapply")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Coffee")).toBeInTheDocument();
    expect(screen.getByDisplayValue("2026-01-01")).toBeInTheDocument();

    await vi.waitFor(
      () =>
        expect(fetch).toHaveBeenCalledWith(
          "/api/import/preview",
          expect.objectContaining({ method: "POST" }),
        ),
      { timeout: 3000 },
    );

    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/save",
        expect.objectContaining({ method: "POST" }),
      ),
    );

    expect(await screen.findByRole("button", { name: "importV2.savedDone" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "importV2.undo" }));

    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input).startsWith("/api/import/batch/5") &&
            (init as RequestInit | undefined)?.method === "DELETE",
        ),
      ).toBe(true),
    );
  });

  it("opens a pending file and retries a failed one", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch({
      pendingFiles: [
        { id: 9, fileName: "pending.csv", reasonCode: "pendingRow", size: 10, status: "pending" },
        { id: 10, fileName: "noreason.csv", reasonCode: null, size: 11, status: "pending" },
      ],
    });
    renderWithQuery(<ImportWorkbench />);

    expect(await screen.findByText("pending.csv")).toBeInTheDocument();
    expect(screen.getAllByText("importV2.reasons.pendingRow")).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "importV2.pending.retry" })[0]!);
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/pending/9",
        expect.objectContaining({ method: "POST" }),
      ),
    );

    await user.click(screen.getAllByRole("button", { name: "importV2.pending.open" })[0]!);
    expect(await screen.findByText("importV2.mapping.reapply")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/import/pending/9",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows a localized parse error when the server rejects the sheet", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      parse: () => jsonResponse({ error: "bad sheet", code: "noRows" }, 400),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByRole("status")).toHaveTextContent("importV2.errors.noRows");
    expect(screen.queryByText("importV2.mapping.reapply")).not.toBeInTheDocument();
  });

  it("imports OCR rows from a PDF document", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch();
    const { container } = renderWithQuery(<ImportWorkbench />);

    await screen.findByText("importV2.source.title");
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    const pdf = new File(["pdf-bytes"], "statement.pdf", { type: "application/pdf" });
    await user.upload(input, pdf);

    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/document",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByText("importV2.mapping.reapply")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/import/parse",
      expect.objectContaining({ method: "POST" }),
    );

    const parseCalls = fetch.mock.calls.filter(([url]) => String(url) === "/api/import/parse");
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([url]) => String(url) === "/api/import/parse").length,
      ).toBeGreaterThan(parseCalls.length),
    );

    await vi.waitFor(
      () => expect(screen.getByRole("button", { name: "importV2.summary.save" })).toBeEnabled(),
      { timeout: 3000 },
    );
    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/save",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const saveBody = JSON.parse(
      String(
        (
          fetch.mock.calls.find(([url]) => String(url) === "/api/import/save")?.[1] as
            RequestInit | undefined
        )?.body,
      ),
    );
    expect(saveBody).toMatchObject({ origin: "upload" });
  });

  it("offers to create an account when the file has none to attach to", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch({ accounts: [] });
    const { container } = renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    expect(await screen.findByText("importV2.mapping.accountRequired")).toBeInTheDocument();
    fireEvent.click(screen.getByText("importV2.mapping.title"));

    await user.type(screen.getByPlaceholderText("importV2.mapping.accountLabel"), "New checking");
    await user.type(screen.getByPlaceholderText("importV2.mapping.accountNumber"), "7788");
    const selects = container.querySelectorAll("details select");
    fireEvent.change(selects[4]!, { target: { value: "card" } });
    const createButtons = screen.getAllByRole("button", {
      name: "importV2.mapping.createAccount",
    });
    await user.click(createButtons[createButtons.length - 1]!);

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/import/accounts",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const body = JSON.parse(
      String(
        (
          fetch.mock.calls.find(
            ([input, init]) =>
              String(input) === "/api/import/accounts" &&
              (init as RequestInit | undefined)?.method === "POST",
          )?.[1] as RequestInit | undefined
        )?.body,
      ),
    );
    expect(body).toMatchObject({
      action: "create",
      label: "New checking",
      number: "7788",
      kind: "card",
    });
  });

  it("surfaces a create-account failure", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch({
      accounts: [],
      accountsPost: () => jsonResponse({ error: "nope" }, 500),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await screen.findByText("importV2.mapping.accountRequired");
    const createButtons = screen.getAllByRole("button", {
      name: "importV2.mapping.createAccount",
    });
    await user.click(createButtons[createButtons.length - 1]!);
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/import/accounts" &&
          (init as RequestInit | undefined)?.method === "POST",
      ),
    ).toBe(false);

    await user.type(screen.getByPlaceholderText("importV2.mapping.accountLabel"), "New checking");
    await user.click(createButtons[createButtons.length - 1]!);

    expect(await screen.findByRole("status")).toHaveTextContent("nope");
  });

  it("offers a force save when the same file was already imported", async () => {
    const user = userEvent.setup();
    let saves = 0;
    const fetch = workbenchFetch({
      save: () => {
        saves += 1;
        if (saves === 1)
          return jsonResponse(
            { error: "already imported", code: "alreadyImported", batchId: 9 },
            409,
          );
        return jsonResponse({ batchId: 10, added: 1, duplicates: 0 });
      },
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await vi.waitFor(
      () =>
        expect(fetch).toHaveBeenCalledWith(
          "/api/import/preview",
          expect.objectContaining({ method: "POST" }),
        ),
      { timeout: 3000 },
    );

    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    expect(screen.getAllByText("importV2.alreadyImported").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "importV2.alreadyImportedForce" }));
    await waitFor(() => expect(saves).toBe(2));
    const second = fetch.mock.calls.filter(([input]) => String(input) === "/api/import/save")[1];
    expect(JSON.parse(String((second?.[1] as RequestInit | undefined)?.body))).toMatchObject({
      force: true,
    });
    expect(await screen.findByRole("button", { name: "importV2.savedDone" })).toBeInTheDocument();
  });

  it("falls back to an empty history when the request fails", async () => {
    workbenchFetch({ batches: () => jsonResponse({ message: "offline" }, 500) });
    renderWithQuery(<ImportWorkbench />);

    expect(await screen.findByText("importV2.history.empty")).toBeInTheDocument();
  });

  it("lists import history and undoes a whole group", async () => {
    const fetch = workbenchFetch({
      batches: [
        {
          id: 3,
          fileName: "group.csv",
          accountLabel: "Checking",
          status: "committed",
          added: 3,
          duplicates: 0,
          errors: 0,
          createdAt: "2026-01-02T00:00:00.000Z",
          groupId: "g-1",
          groupCount: 2,
        },
        {
          id: 4,
          fileName: null,
          accountLabel: null,
          status: "undone",
          added: 1,
          duplicates: 0,
          errors: 0,
          createdAt: "2026-01-01T00:00:00.000Z",
          groupId: null,
          groupCount: 1,
        },
        {
          id: 5,
          fileName: "single.csv",
          accountLabel: "Visa",
          status: "committed",
          added: 1,
          duplicates: 0,
          errors: 0,
          createdAt: "2026-01-03T00:00:00.000Z",
          groupId: null,
          groupCount: 1,
        },
      ],
    });
    renderWithQuery(<ImportWorkbench />);

    expect(await screen.findByText("group.csv")).toBeInTheDocument();
    expect(screen.getByText("importV2.history.noFile")).toBeInTheDocument();
    const undoGroup = screen.getByRole("button", { name: "importV2.history.undoGroup" });
    fireEvent.click(undoGroup);

    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input]) =>
            String(input).startsWith("/api/import/group/g-1") &&
            String(input).includes("confirm=1"),
        ),
      ).toBe(true),
    );

    fireEvent.click(screen.getByRole("button", { name: "importV2.history.undo" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input]) =>
            String(input).startsWith("/api/import/batch/5") && String(input).includes("confirm=1"),
        ),
      ).toBe(true),
    );
  });

  it("shows the history loading state", async () => {
    workbenchFetch({ batches: () => new Promise<Response>(() => {}) });
    renderWithQuery(<ImportWorkbench />);

    expect(await screen.findByText("importV2.history.loading")).toBeInTheDocument();
  });

  it("uploads a file and reparse controls keep the same source", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch();
    const { container } = renderWithQuery(<ImportWorkbench />);

    await screen.findByText("importV2.source.title");
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    await user.upload(
      input,
      new File(["date,description,amount\n2026-01-01,Coffee,-12"], "statement.csv", {
        type: "text/csv",
      }),
    );

    expect(await screen.findByText("importV2.mapping.reapply")).toBeInTheDocument();
    fireEvent.click(screen.getByText("importV2.mapping.title"));

    const parseCalls = () =>
      fetch.mock.calls.filter(([target]) => String(target) === "/api/import/parse").length;
    const initialParses = parseCalls();

    fireEvent.change(screen.getByLabelText("importV2.appPreset"), {
      target: { value: "ynab" },
    });
    await user.click(screen.getByRole("button", { name: "importV2.appPresetApply" }));
    await waitFor(() => expect(parseCalls()).toBeGreaterThan(initialParses));
    const afterPreset = parseCalls();

    let selects = container.querySelectorAll("details select");
    fireEvent.change(selects[0]!, { target: { value: "Other" } });
    await waitFor(() => expect(parseCalls()).toBeGreaterThan(afterPreset));
    const afterSheet = parseCalls();

    const header = screen.getByLabelText("importV2.mapping.headerRow");
    fireEvent.change(header, { target: { value: "2" } });
    fireEvent.blur(header);
    await waitFor(() => expect(parseCalls()).toBeGreaterThan(afterSheet));
    const afterHeader = parseCalls();

    selects = container.querySelectorAll("details select");
    fireEvent.change(selects[1]!, { target: { value: "mdy" } });
    fireEvent.change(selects[2]!, { target: { value: "explicit" } });
    fireEvent.change(selects[3]!, { target: { value: "1" } });
    fireEvent.change(selects[4]!, { target: { value: "0" } });
    fireEvent.change(selects[3]!, { target: { value: "" } });
    fireEvent.change(selects[4]!, { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "importV2.mapping.apply" }));
    await waitFor(() => expect(parseCalls()).toBeGreaterThan(afterHeader));

    await user.click(screen.getByRole("button", { name: "importV2.mapping.cancel" }));
    expect(await screen.findByText("importV2.source.title")).toBeInTheDocument();
  });

  it("keeps locally invalid rows in the grid as errors", async () => {
    const user = userEvent.setup();
    const invalidRows: ImportDraftRow[] = [
      { ...draft, rowIndex: 0, description: "No date", date: "", kind: "income" },
      { ...draft, rowIndex: 1, description: "Bad date", date: "not-a-date", kind: "transfer" },
      { ...draft, rowIndex: 2, description: "Zero", amount: "0" },
    ];
    workbenchFetch({
      parse: () =>
        jsonResponse(parseWith({ rows: { total: 3, offset: 0, limit: 1000, page: invalidRows } })),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByText("importV2.reasons.dateMissing")).toBeInTheDocument();
    expect(screen.getByText("importV2.reasons.dateInvalid")).toBeInTheDocument();
    expect(screen.getByText("importV2.reasons.amountZero")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "importV2.summary.save" })).toBeDisabled();

    const grid = within(screen.getByRole("table"));
    const amounts = grid.getAllByLabelText("importV2.mapping.fields.amount");
    await user.clear(amounts[2]!);
    await user.type(amounts[2]!, "5");
    await user.click(grid.getAllByLabelText("importV2.grid.include")[0]!);
    await user.click(grid.getAllByRole("button", { name: "importV2.grid.remove" })[2]!);
    expect(grid.getAllByLabelText("importV2.mapping.fields.amount")).toHaveLength(2);
  });

  it("surfaces a preview failure and lets the mapping be cancelled", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      preview: () => jsonResponse({ error: "preview down" }, 500),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByRole("status")).toHaveTextContent("preview down");
    await user.click(screen.getByRole("button", { name: "importV2.summary.cancel" }));
    expect(await screen.findByText("importV2.source.title")).toBeInTheDocument();
  });

  it("loads every parse page before showing the grid", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      parse: () =>
        jsonResponse(parseWith({ rows: { total: 2, offset: 0, limit: 1000, page: [draft] } })),
      parsePage: () =>
        jsonResponse({
          rows: { page: [{ ...draft, rowIndex: 1, accountId: 99, description: "Taxi" }] },
        }),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByDisplayValue("Taxi")).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getAllByLabelText("importV2.mapping.fields.description"),
    ).toHaveLength(2);
  });

  it("stops loading when a parse page comes back empty", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      parse: () =>
        jsonResponse(parseWith({ rows: { total: 2, offset: 0, limit: 1000, page: [draft] } })),
      parsePage: () => jsonResponse({ rows: { page: [] } }),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByDisplayValue("Coffee")).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getAllByLabelText("importV2.mapping.fields.description"),
    ).toHaveLength(1);
  });

  it("pre-fills the new account from a parse account hint", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      accounts: [],
      members: null,
      parse: () =>
        jsonResponse(
          parseWith({
            account: null,
            accountHint: { provider: "leumi", kind: "bank", label: "Leumi checking" },
            header: { row: 0, cells: ["", "Description", "Amount"] },
            warnings: [{}],
          }),
        ),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByDisplayValue("Leumi checking")).toBeInTheDocument();
  });

  it("keeps a hinted account label when one is already typed", async () => {
    const user = userEvent.setup();
    workbenchFetch({
      accounts: [],
      parse: () =>
        jsonResponse(
          parseWith({
            account: null,
            accountHint: { provider: "leumi", kind: "bank", label: "Leumi checking" },
          }),
        ),
    });
    renderWithQuery(<ImportWorkbench defaultAccountLabel="Preset" />);

    await pasteStatement(user);

    expect(await screen.findByDisplayValue("Preset")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Leumi checking")).not.toBeInTheDocument();
  });

  it("saves multi-account groups, finishes the pending file and dismisses the result", async () => {
    const user = userEvent.setup();
    const secondDraft = { ...draft, rowIndex: 1, accountId: 2, description: "Taxi" };
    const fetch = workbenchFetch({
      accounts: [account, visa],
      pendingFiles: [
        { id: 9, fileName: "pending.csv", reasonCode: "pendingRow", size: 10, status: "pending" },
      ],
      parse: () =>
        jsonResponse(
          parseWith({
            account: null,
            rows: { total: 2, offset: 0, limit: 1000, page: [draft, secondDraft] },
          }),
        ),
    });
    renderWithQuery(<ImportWorkbench />);

    await user.click(await screen.findByRole("button", { name: "importV2.pending.open" }));
    await vi.waitFor(
      () =>
        expect(fetch).toHaveBeenCalledWith(
          "/api/import/preview",
          expect.objectContaining({ method: "POST" }),
        ),
      { timeout: 3000 },
    );

    const parsesBeforeReapply = fetch.mock.calls.filter(
      ([input]) => String(input) === "/api/import/pending/9",
    ).length;
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([input]) => String(input) === "/api/import/pending/9").length,
      ).toBeGreaterThan(parsesBeforeReapply),
    );

    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([input]) => String(input) === "/api/import/save"),
      ).toHaveLength(2),
    );
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/import/pending/9" &&
          JSON.parse(String((init as RequestInit | undefined)?.body)).action === "finish",
      ),
    ).toBe(true);
    const firstSave = JSON.parse(
      String(
        (
          fetch.mock.calls.find(([input]) => String(input) === "/api/import/save")?.[1] as
            RequestInit | undefined
        )?.body,
      ),
    );
    expect(firstSave.groupId).toBeTruthy();

    await user.click(await screen.findByRole("button", { name: "importV2.savedDone" }));
    expect(screen.queryByRole("button", { name: "importV2.savedDone" })).not.toBeInTheDocument();
  });

  it("saves a statement balance and surfaces an undo failure", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch({
      batchDelete: () => jsonResponse({ error: "undo down" }, 500),
      parse: () =>
        jsonResponse(parseWith({ balance: { value: 500, asOf: "2026-01-01", rowIndex: -2 } })),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await vi.waitFor(
      () => expect(screen.getByRole("button", { name: "importV2.summary.save" })).toBeEnabled(),
      { timeout: 3000 },
    );
    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    await user.click(await screen.findByRole("button", { name: "importV2.undo" }));

    expect(await screen.findByRole("status")).toHaveTextContent("undo down");
    const saveBody = JSON.parse(
      String(
        (
          fetch.mock.calls.find(([url]) => String(url) === "/api/import/save")?.[1] as
            RequestInit | undefined
        )?.body,
      ),
    );
    expect(saveBody.balance).toMatchObject({ value: 500 });
  });

  it("blocks a retry after the rows changed following a failed save", async () => {
    const user = userEvent.setup();
    workbenchFetch({ save: () => jsonResponse({ error: "save failed" }, 500) });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await vi.waitFor(
      () => expect(screen.getByRole("button", { name: "importV2.summary.save" })).toBeEnabled(),
      { timeout: 3000 },
    );
    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    expect(await screen.findByRole("status")).toHaveTextContent("save failed");

    await user.click(screen.getByText("importV2.summary.includePossible"));
    await user.click(screen.getByRole("button", { name: "importV2.summary.save" }));
    expect(await screen.findByRole("status")).toHaveTextContent("importV2.partialEditBlocked");
  });

  it("ignores a stale pasted parse result and a stale rejection", async () => {
    const user = userEvent.setup();
    let calls = 0;
    const deferred: Array<{
      resolve: (value: Response) => void;
      reject: (reason: unknown) => void;
    }> = [];
    workbenchFetch({
      parse: () => {
        calls += 1;
        if (calls === 1) return jsonResponse(parseResult);
        return new Promise<Response>((resolve, reject) => deferred.push({ resolve, reject }));
      },
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await screen.findByText("importV2.mapping.reapply");

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(2));
    deferred[1]!.resolve(jsonResponse(parseResult));
    deferred[0]!.resolve(jsonResponse(parseResult));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "importV2.mapping.reapply" })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(4));
    deferred[3]!.resolve(jsonResponse(parseResult));
    deferred[2]!.reject(new Error("stale"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "importV2.mapping.reapply" })).toBeInTheDocument(),
    );
  });

  it("ignores a stale file parse result", async () => {
    const user = userEvent.setup();
    let calls = 0;
    const deferred: Array<{
      resolve: (value: Response) => void;
      reject: (reason: unknown) => void;
    }> = [];
    workbenchFetch({
      parse: () => {
        calls += 1;
        if (calls === 1) return jsonResponse(parseResult);
        return new Promise<Response>((resolve, reject) => deferred.push({ resolve, reject }));
      },
    });
    const { container } = renderWithQuery(<ImportWorkbench />);

    await screen.findByText("importV2.source.title");
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    await user.upload(input, new File(["a,b,c"], "statement.csv", { type: "text/csv" }));
    await screen.findByText("importV2.mapping.reapply");

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(2));
    deferred[1]!.resolve(jsonResponse(parseResult));
    deferred[0]!.resolve(jsonResponse(parseResult));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "importV2.mapping.reapply" })).toBeInTheDocument(),
    );
  });

  it("ignores a stale pending-file parse result", async () => {
    const user = userEvent.setup();
    let calls = 0;
    const deferred: Array<{
      resolve: (value: Response) => void;
      reject: (reason: unknown) => void;
    }> = [];
    workbenchFetch({
      pendingFiles: [
        { id: 9, fileName: "pending.csv", reasonCode: "pendingRow", size: 10, status: "pending" },
      ],
      parse: () => {
        calls += 1;
        if (calls === 1) return jsonResponse(parseResult);
        return new Promise<Response>((resolve, reject) => deferred.push({ resolve, reject }));
      },
    });
    renderWithQuery(<ImportWorkbench />);

    await user.click(await screen.findByRole("button", { name: "importV2.pending.open" }));
    await screen.findByText("importV2.mapping.reapply");

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await waitFor(() => expect(deferred).toHaveLength(2));
    deferred[1]!.resolve(jsonResponse(parseResult));
    deferred[0]!.resolve(jsonResponse(parseResult));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "importV2.mapping.reapply" })).toBeInTheDocument(),
    );
  });

  it("surfaces a coded parse rejection without a message", async () => {
    const user = userEvent.setup();
    workbenchFetch({ parse: () => jsonResponse({ code: "boom" }, 500) });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByRole("status")).toHaveTextContent("importV2.errors.boom");
  });

  it("reports a document with no extracted rows", async () => {
    const user = userEvent.setup();
    workbenchFetch({ document: () => jsonResponse({ rows: [] }) });
    const { container } = renderWithQuery(<ImportWorkbench />);

    await screen.findByText("importV2.source.title");
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    await user.upload(input, new File(["pdf"], "empty.pdf", { type: "application/pdf" }));

    expect(await screen.findByRole("status")).toHaveTextContent("importV2.errors.noRows");
  });

  it("lets a server preview override a local row outcome", async () => {
    const user = userEvent.setup();
    const valid = { ...draft, rowIndex: 0, description: "Good" };
    const invalid = { ...draft, rowIndex: 1, description: "Bad", date: "" };
    workbenchFetch({
      parse: () =>
        jsonResponse(
          parseWith({ rows: { total: 2, offset: 0, limit: 1000, page: [valid, invalid] } }),
        ),
      preview: () =>
        jsonResponse({
          rows: [
            {
              rowIndex: 1,
              status: "error",
              code: "dateInvalid",
              kind: "expense",
              kindSource: "default",
              categoryId: null,
              categorySource: null,
              confidence: 0,
              reasons: [],
            },
          ],
          summary: { ...previewSummary, ready: 1, errors: 1 },
        }),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByText("importV2.reasons.dateInvalid")).toBeInTheDocument();
    expect(screen.queryByText("importV2.reasons.dateMissing")).not.toBeInTheDocument();
  });

  it("ignores stale preview responses from an older parse", async () => {
    const user = userEvent.setup();
    let parseCount = 0;
    const previewDefs: Array<{
      resolve: (value: Response) => void;
      reject: (reason: unknown) => void;
    }> = [];
    workbenchFetch({
      parse: () => {
        parseCount += 1;
        const description = ["Alpha", "Beta", "Gamma", "Delta"][parseCount - 1] ?? "Later";
        return jsonResponse(
          parseWith({
            rows: {
              total: 1,
              offset: 0,
              limit: 1000,
              page: [{ ...draft, description }],
            },
          }),
        );
      },
      preview: () =>
        new Promise<Response>((resolve, reject) => previewDefs.push({ resolve, reject })),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await screen.findByDisplayValue("Alpha");
    await vi.waitFor(() => expect(previewDefs).toHaveLength(1), { timeout: 3000 });

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await screen.findByDisplayValue("Beta");
    await vi.waitFor(() => expect(previewDefs).toHaveLength(2), { timeout: 3000 });
    previewDefs[1]!.resolve(jsonResponse(previewResult));
    previewDefs[0]!.resolve(jsonResponse(previewResult));
    await waitFor(() => expect(screen.getByDisplayValue("Beta")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await screen.findByDisplayValue("Gamma");
    await vi.waitFor(() => expect(previewDefs).toHaveLength(3), { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await screen.findByDisplayValue("Delta");
    await vi.waitFor(() => expect(previewDefs).toHaveLength(4), { timeout: 3000 });
    previewDefs[3]!.resolve(jsonResponse(previewResult));
    previewDefs[2]!.reject(new Error("stale preview"));
    await waitFor(() => expect(screen.getByDisplayValue("Delta")).toBeInTheDocument());
  });

  it("renders the grid while sheet metadata is still loading", async () => {
    const user = userEvent.setup();
    workbenchFetch({ sheet: () => new Promise<Response>(() => {}) });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);

    expect(await screen.findByDisplayValue("Coffee")).toBeInTheDocument();
  });

  it("ignores a parse that becomes stale while loading its pages", async () => {
    const user = userEvent.setup();
    let parseCalls = 0;
    let resolvePage: ((value: Response) => void) | undefined;
    workbenchFetch({
      parse: () => {
        parseCalls += 1;
        if (parseCalls === 1) return jsonResponse(parseResult);
        if (parseCalls === 2)
          return jsonResponse(
            parseWith({
              rows: {
                total: 2,
                offset: 0,
                limit: 1000,
                page: [{ ...draft, description: "Two" }],
              },
            }),
          );
        return jsonResponse(
          parseWith({
            rows: {
              total: 1,
              offset: 0,
              limit: 1000,
              page: [{ ...draft, description: "Three" }],
            },
          }),
        );
      },
      parsePage: () =>
        new Promise<Response>((resolve) => {
          resolvePage = resolve;
        }),
    });
    renderWithQuery(<ImportWorkbench />);

    await pasteStatement(user);
    await screen.findByDisplayValue("Coffee");

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await vi.waitFor(() => expect(parseCalls).toBe(2));
    await vi.waitFor(() => expect(resolvePage).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "importV2.mapping.reapply" }));
    await screen.findByDisplayValue("Three");

    resolvePage!(jsonResponse({ rows: { page: [{ ...draft, rowIndex: 1, description: "Two" }] } }));
    await waitFor(() => expect(screen.getByDisplayValue("Three")).toBeInTheDocument());
  });

  it("has no serious or critical axe violations", async () => {
    workbenchFetch();
    const { container } = renderWithQuery(<ImportWorkbench />);
    await screen.findByText("importV2.source.title");

    await expectNoSeriousA11yViolations(container);
  });

  it("applies an inflow/outflow app preset to the mapping", async () => {
    const user = userEvent.setup();
    const fetch = workbenchFetch();
    const { container } = renderWithQuery(<ImportWorkbench />);
    await screen.findByText("importV2.source.title");
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    await user.upload(
      input,
      new File(
        ["Date,Payee,Outflow,Inflow,Category,Account\n01/02/2026,Coffee,12,,Food,Checking"],
        "register.csv",
        { type: "text/csv" },
      ),
    );
    expect(await screen.findByText("importV2.mapping.reapply")).toBeInTheDocument();
    fireEvent.click(screen.getByText("importV2.mapping.title"));
    const parseCalls = () =>
      fetch.mock.calls.filter(([target]) => String(target) === "/api/import/parse").length;
    const before = parseCalls();
    fireEvent.change(screen.getByLabelText("importV2.appPreset"), {
      target: { value: "ynab" },
    });
    await user.click(screen.getByRole("button", { name: "importV2.appPresetApply" }));
    await waitFor(() => expect(parseCalls()).toBeGreaterThan(before));
  });
});
