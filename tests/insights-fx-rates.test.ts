import { beforeEach, describe, expect, it, vi } from "vitest";

// L1: daily FX closes. Only three-letter non-ILS codes are asked for, a failed provider leaves the
// currency out, and the day cache means a second read does not call the network again.
const fetchExternalMock = vi.hoisted(() => vi.fn());
const demo = vi.hoisted(() => ({ on: false }));

vi.mock("@/server/lib/fetch-external", () => ({ fetchExternal: fetchExternalMock }));
vi.mock("@/server/demo/mode", () => ({ isDemoMode: () => demo.on }));

describe("dailyRates", () => {
  beforeEach(() => {
    fetchExternalMock.mockReset();
    demo.on = false;
  });

  it("returns no rates in demo mode without touching the network", async () => {
    demo.on = true;
    const { dailyRates } = await import("@/server/insights/fx-rates");
    await expect(dailyRates(["EUR"], "2026-01-15")).resolves.toEqual({});
    expect(fetchExternalMock).not.toHaveBeenCalled();
  });

  it("ignores invalid codes and ILS", async () => {
    const { dailyRates } = await import("@/server/insights/fx-rates");
    await expect(dailyRates(["usd", "EURO", "ILS"], "2026-01-15")).resolves.toEqual({});
    expect(fetchExternalMock).not.toHaveBeenCalled();
  });

  it("maps local market timestamps to dates and drops zero closes", async () => {
    fetchExternalMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chart: {
          result: [
            {
              timestamp: [1_700_000_000],
              indicators: { quote: [{ close: [4.1] }] },
              meta: { gmtoffset: 7200 },
            },
          ],
        },
      }),
    });
    const { dailyRates } = await import("@/server/insights/fx-rates");
    const rates = await dailyRates(["GBP"], "2026-01-15");
    expect(rates.GBP).toEqual([{ date: "2023-11-15", close: 4.1 }]);
    expect(fetchExternalMock.mock.calls[0][0]).toContain("GBPILS=X");
  });

  it("retries a provider failure on the next read instead of caching it for the day", async () => {
    fetchExternalMock.mockResolvedValue({ ok: false, status: 503 });
    const { dailyRates } = await import("@/server/insights/fx-rates");
    await expect(dailyRates(["CHF"], "2026-01-15")).resolves.toEqual({ CHF: [] });
    await expect(dailyRates(["CHF"], "2026-01-15")).resolves.toEqual({ CHF: [] });
    expect(fetchExternalMock).toHaveBeenCalledTimes(2);
  });

  it("retries an empty payload instead of caching it for the day", async () => {
    fetchExternalMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chart: { result: [{ timestamp: [], indicators: { quote: [{ close: [] }] } }] },
      }),
    });
    const { dailyRates } = await import("@/server/insights/fx-rates");
    await expect(dailyRates(["AUD"], "2026-01-15")).resolves.toEqual({ AUD: [] });
    await expect(dailyRates(["AUD"], "2026-01-15")).resolves.toEqual({ AUD: [] });
    expect(fetchExternalMock).toHaveBeenCalledTimes(2);
  });

  it("caches the first successful read after a failure", async () => {
    fetchExternalMock.mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        chart: {
          result: [
            {
              timestamp: [1_700_000_000],
              indicators: { quote: [{ close: [4.2] }] },
              meta: { gmtoffset: 0 },
            },
          ],
        },
      }),
    });
    const { dailyRates } = await import("@/server/insights/fx-rates");
    await expect(dailyRates(["JPY"], "2026-01-15")).resolves.toEqual({ JPY: [] });
    const recovered = await dailyRates(["JPY"], "2026-01-15");
    expect(recovered.JPY?.[0]?.close).toBe(4.2);
    await dailyRates(["JPY"], "2026-01-15");
    expect(fetchExternalMock).toHaveBeenCalledTimes(2);
  });
});
