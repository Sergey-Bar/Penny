import { deflateRawSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { elements, readXlsx, readXlsxWorkbook } from "@/lib/xlsx";

interface Entry {
  name: string;
  data: string | Uint8Array;
  method?: 0 | 8;
  compressedSize?: number;
  uncompressedSize?: number;
}

const u16 = (buf: Buffer, value: number, offset: number) =>
  buf.writeUInt16LE(value & 0xffff, offset);
const u32 = (buf: Buffer, value: number, offset: number) => buf.writeUInt32LE(value >>> 0, offset);

function zip(entries: Entry[], eocdCount?: number): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw = Buffer.from(entry.data);
    const method = entry.method ?? 8;
    const compressed = method === 8 ? deflateRawSync(raw) : raw;
    const compressedSize = entry.compressedSize ?? compressed.length;
    const uncompressedSize = entry.uncompressedSize ?? raw.length;

    const local = Buffer.alloc(30);
    u32(local, 0x04034b50, 0);
    u16(local, 20, 4);
    u16(local, 0, 6);
    u16(local, method, 8);
    u16(local, 0, 10);
    u16(local, 0, 12);
    u32(local, 0, 14);
    u32(local, compressedSize, 18);
    u32(local, uncompressedSize, 22);
    u16(local, name.length, 26);
    u16(local, 0, 28);
    const localOffset = offset;
    locals.push(local, name, compressed);
    offset += local.length + name.length + compressed.length;

    const central = Buffer.alloc(46);
    u32(central, 0x02014b50, 0);
    u16(central, 20, 4);
    u16(central, 20, 6);
    u16(central, 0, 8);
    u16(central, method, 10);
    u16(central, 0, 12);
    u16(central, 0, 14);
    u32(central, 0, 16);
    u32(central, compressedSize, 20);
    u32(central, uncompressedSize, 24);
    u16(central, name.length, 28);
    u16(central, 0, 30);
    u16(central, 0, 32);
    u16(central, 0, 34);
    u16(central, 0, 36);
    u32(central, 0, 38);
    u32(central, localOffset, 42);
    centrals.push(central, name);
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  const count = eocdCount ?? entries.length;
  u32(eocd, 0x06054b50, 0);
  u16(eocd, 0, 4);
  u16(eocd, 0, 6);
  u16(eocd, count, 8);
  u16(eocd, count, 10);
  u32(eocd, centralDir.length, 12);
  u32(eocd, offset, 16);
  u16(eocd, 0, 20);
  return new Uint8Array(Buffer.concat([...locals, centralDir, eocd]));
}

const workbook = (sheets: string, opts: { date1904?: string; pr?: string } = {}) =>
  `<?xml version="1.0"?><workbook><workbookPr${
    opts.date1904 ? ` date1904="${opts.date1904}"` : ""
  }/><sheets>${sheets}</sheets></workbook>`;

const rels = (items: string) => `<Relationships>${items}</Relationships>`;
const rel = (id: string, target: string) => `<Relationship Id="${id}" Target="${target}"/>`;
const cell = (ref: string, attrs: string, inner: string) => `<c r="${ref}"${attrs}>${inner}</c>`;

describe("elements", () => {
  it("yields open/close and self-closing tags in order", () => {
    expect([...elements('<row a="1"><c b="2"/>text</row>', "row")]).toEqual([
      { attrs: ' a="1"', inner: '<c b="2"/>text' },
    ]);
    expect([...elements('<c a="1"/><c b="2"></c>', "c")]).toEqual([
      { attrs: ' a="1"' },
      { attrs: ' b="2"', inner: "" },
    ]);
  });

  it("ignores tag names that only share a prefix", () => {
    expect([...elements("<rowX>no</rowX><row>yes</row>", "row")]).toEqual([
      { attrs: "", inner: "yes" },
    ]);
  });

  it("returns when an opening tag has no closing bracket", () => {
    expect([...elements("<row broken", "row")]).toEqual([]);
    expect([...elements("<row", "row")]).toEqual([]);
  });

  it("skips unclosed elements after the first missing close", () => {
    expect([...elements("<row>a<row>b", "row")]).toEqual([]);
  });
});

describe("readXlsxWorkbook", () => {
  const standard = () =>
    zip([
      {
        name: "xl/workbook.xml",
        data: workbook(
          `<sheet name="Domestic &amp; home" sheetId="1" r:id="rId1"/>
           <sheet name="Abroad" state="hidden" sheetId="2" r:id="rId2"/>
           <sheet name="Very" state="veryHidden" sheetId="3" r:id="rId3"/>`,
        ),
      },
      {
        name: "xl/_rels/workbook.xml.rels",
        data: rels(
          rel("rId1", "worksheets/sheet1.xml") +
            rel("rId2", "/xl/worksheets/sheet2.xml") +
            rel("rId3", "xl/worksheets/sheet3.xml"),
        ),
      },
      {
        name: "xl/sharedStrings.xml",
        data: "<sst><si><t>Alpha</t></si><si><r><t>Be</t></r><r><t>ta</t></r></si><si><t>A &amp; B &#x41; &#66; &quot;</t></si><si><r><t>Keep</t></r><rPh><t>phonetic</t></rPh></si></sst>",
      },
      {
        name: "xl/worksheets/sheet1.xml",
        data:
          "<worksheet><sheetData>" +
          `<row r="1">${cell("A1", ' t="s"', "<v>1</v>")}${cell("C1", "", "<v>45292</v>")}</row>` +
          `<row r="2">${cell("A2", ' t="inlineStr"', "<is><t>Hello </t><t>world</t></is>")}${cell(
            "B2",
            "",
            "<v> 5 </v>",
          )}</row>` +
          `<row r="3">${cell("XFE1", "", "<v>1</v>")}${cell("A3", "", "<v>7</v>")}</row>` +
          `<row r="4">${cell("A4", "", "<v></v>")}</row>` +
          "</sheetData></worksheet>",
      },
      { name: "xl/worksheets/sheet2.xml", data: "<worksheet><sheetData/></worksheet>" },
      { name: "xl/worksheets/sheet3.xml", data: "<worksheet><sheetData/></worksheet>" },
    ]);

  it("reads sheet names, order, hidden flags, shared strings and cells", async () => {
    const out = await readXlsxWorkbook(standard());
    expect(out.date1904).toBe(false);
    expect(out.sheets.map((s) => [s.name, s.hidden])).toEqual([
      ["Domestic & home", false],
      ["Abroad", true],
      ["Very", true],
    ]);
    expect(out.sheets[0].rows).toEqual([["Beta", "", "45292"], ["Hello world", "5"], ["7"]]);
    expect(out.sheets[1].rows).toEqual([]);
  });

  it("flattens every sheet in workbook order", async () => {
    expect(await readXlsx(standard())).toEqual([
      ["Beta", "", "45292"],
      ["Hello world", "5"],
      ["7"],
    ]);
  });

  it("fills fallbacks for missing names and relationships, and self-closing parts", async () => {
    const out = await readXlsxWorkbook(
      zip([
        {
          name: "xl/workbook.xml",
          data: workbook('<sheet sheetId="1" r:id="rId1"/><sheet sheetId="2"/>'),
        },
        {
          name: "xl/_rels/workbook.xml.rels",
          data: rels(
            '<Relationship Target="xl/worksheets/sheet1.xml"/>' +
              '<Relationship Id="rId2"/>' +
              rel("rId1", "worksheets/sheet1.xml"),
          ),
        },
        {
          name: "xl/sharedStrings.xml",
          data: "<sst><si/><si><t/></si><si><t>A</t></si></sst>",
        },
        {
          name: "xl/worksheets/sheet1.xml",
          data:
            "<worksheet><sheetData><row>" +
            '<c r="A1" t="s"><v>9</v></c>' +
            '<c r="B1"/>' +
            '<c r="C1" t="inlineStr"><is><t/></is></c>' +
            '<c r="D1"><v>x</v></c>' +
            "</row></sheetData></worksheet>",
        },
        { name: "xl/worksheets/sheet2.xml", data: "<worksheet><sheetData/></worksheet>" },
      ]),
    );
    expect(out.sheets.map((s) => [s.name, s.rows])).toEqual([
      ["Sheet1", [["", "", "", "x"]]],
      ["Sheet2", []],
    ]);
  });

  it("accepts an ArrayBuffer as well as a Uint8Array", async () => {
    const bytes = standard();
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    expect((await readXlsxWorkbook(buffer)).sheets).toHaveLength(3);
  });

  it("detects the 1904 date system in both spellings", async () => {
    const base = (flag: string) =>
      zip([
        {
          name: "xl/workbook.xml",
          data: workbook('<sheet name="S" r:id="rId1"/>', { date1904: flag }),
        },
        {
          name: "xl/_rels/workbook.xml.rels",
          data: rels(rel("rId1", "worksheets/sheet1.xml")),
        },
        { name: "xl/worksheets/sheet1.xml", data: "<worksheet><sheetData/></worksheet>" },
      ]);
    expect((await readXlsxWorkbook(base("1"))).date1904).toBe(true);
    expect((await readXlsxWorkbook(base("true"))).date1904).toBe(true);
  });

  it("falls back to worksheet file order when there is no workbook.xml", async () => {
    const out = await readXlsxWorkbook(
      zip([
        {
          name: "xl/worksheets/sheet10.xml",
          data: `<worksheet><sheetData><row>${cell("A1", "", "<v>10</v>")}</row></sheetData></worksheet>`,
        },
        {
          name: "xl/worksheets/sheet2.xml",
          data: `<worksheet><sheetData><row>${cell("A1", "", "<v>2</v>")}</row></sheetData></worksheet>`,
        },
      ]),
    );
    expect(out.sheets.map((s) => [s.name, s.hidden, s.rows])).toEqual([
      ["Sheet1", false, [["2"]]],
      ["Sheet2", false, [["10"]]],
    ]);
  });

  it("uses the next worksheet when a sheet relationship is missing or dangling", async () => {
    const out = await readXlsxWorkbook(
      zip([
        {
          name: "xl/workbook.xml",
          data: workbook(
            '<sheet name="First" r:id="rId1"/><sheet name="Fallback" r:id="rIdMissing"/>',
          ),
        },
        {
          name: "xl/_rels/workbook.xml.rels",
          data: rels(rel("rId1", "worksheets/sheet1.xml") + rel("rId2", "missing.xml")),
        },
        { name: "xl/worksheets/sheet1.xml", data: "<worksheet><sheetData/></worksheet>" },
        { name: "xl/worksheets/sheet2.xml", data: "<worksheet><sheetData/></worksheet>" },
      ]),
    );
    expect(out.sheets.map((s) => s.name)).toEqual(["First", "Fallback"]);
  });

  it("skips a sheet relationship that points at a missing file", async () => {
    await expect(
      readXlsxWorkbook(
        zip([
          {
            name: "xl/workbook.xml",
            data: workbook('<sheet name="Ghost" r:id="rId1"/>'),
          },
          {
            name: "xl/_rels/workbook.xml.rels",
            data: rels(rel("rId1", "worksheets/nope.xml")),
          },
        ]),
      ),
    ).rejects.toThrow("no worksheet");
  });

  it("throws when the workbook has no worksheets", async () => {
    await expect(readXlsxWorkbook(zip([]))).rejects.toThrow("no worksheet");
    await expect(
      readXlsxWorkbook(zip([{ name: "xl/workbook.xml", data: workbook("") }])),
    ).rejects.toThrow("no worksheet");
  });

  it("stops reading a stored entry past the byte limit", async () => {
    await expect(
      readXlsxWorkbook(
        zip([
          {
            name: "xl/workbook.xml",
            data: "0123456789",
            method: 0,
            compressedSize: 10,
            uncompressedSize: 0,
          },
        ]),
        { maxUncompressed: 5 },
      ),
    ).rejects.toThrow("zipBomb");
  });
});

describe("zip safety branches", () => {
  it("rejects a buffer without an end-of-central-directory record", async () => {
    await expect(readXlsxWorkbook(new Uint8Array(40))).rejects.toThrow("not a zip file");
  });

  it("rejects a bad central directory signature", async () => {
    const bytes = zip([{ name: "xl/workbook.xml", data: "<workbook/>" }]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocd = bytes.length - 22;
    const central = view.getUint32(eocd + 16, true);
    view.setUint32(central, 0, true);
    await expect(readXlsxWorkbook(bytes)).rejects.toThrow("bad zip directory");
  });

  it("rejects a directory whose declared size exceeds the limit", async () => {
    await expect(
      readXlsxWorkbook(
        zip([
          {
            name: "xl/workbook.xml",
            data: "<workbook/>",
            uncompressedSize: 10,
          },
        ]),
        { maxUncompressed: 1 },
      ),
    ).rejects.toThrow("zipBomb");
  });

  it("rejects an excessive compression ratio", async () => {
    await expect(
      readXlsxWorkbook(
        zip([
          {
            name: "xl/workbook.xml",
            data: "<workbook/>",
            compressedSize: 1,
            uncompressedSize: 100,
          },
        ]),
        { maxRatio: 1 },
      ),
    ).rejects.toThrow("zipBomb");
  });

  it("swallows a failed stream cancellation while enforcing the limit", async () => {
    class FakeBlob {
      stream() {
        return {
          pipeThrough: () =>
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(100));
              },
              cancel() {
                return Promise.reject(new Error("cancel failed"));
              },
            }),
        };
      }
    }
    vi.stubGlobal("Blob", FakeBlob);
    try {
      await expect(
        readXlsxWorkbook(zip([{ name: "xl/workbook.xml", data: "x", uncompressedSize: 1 }]), {
          maxUncompressed: 5,
        }),
      ).rejects.toThrow("zipBomb");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects an unsupported compression method", async () => {
    const bytes = zip([{ name: "xl/workbook.xml", data: "<workbook/>", method: 0 }]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocd = bytes.length - 22;
    const central = view.getUint32(eocd + 16, true);
    view.setUint16(central + 10, 9, true);
    await expect(readXlsxWorkbook(bytes)).rejects.toThrow("unsupported zip method 9");
  });

  it("stops an inflating stream once it produces too many bytes", async () => {
    await expect(
      readXlsxWorkbook(
        zip([
          {
            name: "xl/workbook.xml",
            data: "<workbook/>" + "x".repeat(2000),
            uncompressedSize: 1,
          },
        ]),
        { maxUncompressed: 20, maxRatio: 1_000_000 },
      ),
    ).rejects.toThrow("zipBomb");
  });

  it("reads a stored (method 0) entry", async () => {
    const out = await readXlsxWorkbook(
      zip([
        {
          name: "xl/workbook.xml",
          data: workbook('<sheet name="Stored" r:id="rId1"/>'),
          method: 0,
        },
        {
          name: "xl/_rels/workbook.xml.rels",
          data: rels(rel("rId1", "worksheets/sheet1.xml")),
          method: 0,
        },
        {
          name: "xl/worksheets/sheet1.xml",
          data: `<worksheet><sheetData><row>${cell("A1", "", "<v>9</v>")}</row></sheetData></worksheet>`,
          method: 0,
        },
      ]),
    );
    expect(out.sheets.map((s) => [s.name, s.rows])).toEqual([["Stored", [["9"]]]]);
  });
});
