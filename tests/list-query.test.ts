import { describe, expect, it } from "vitest";
import { parseListQuery } from "@/server/lib/http/list";
import { ApiError } from "@/server/lib/api-error";

const contract = {
  defaultLimit: 50,
  maxLimit: 200,
  allowedSort: ["date", "charged_amount"],
  defaultSort: "date",
  defaultOrder: "desc" as const,
};

describe("parseListQuery", () => {
  it("returns the contract defaults", () => {
    expect(parseListQuery("http://x/api/transactions", contract)).toEqual({
      limit: 50,
      offset: 0,
      sort: "date",
      order: "desc",
    });
  });

  it("accepts a valid limit, offset, sort and order", () => {
    expect(
      parseListQuery(
        "http://x/api/transactions?limit=120&offset=240&sort=charged_amount&order=asc",
        contract,
      ),
    ).toEqual({ limit: 120, offset: 240, sort: "charged_amount", order: "asc" });
  });

  it.each(["abc", "0", "1.5", "-1", "201"])("rejects limit=%s with a 400", (limit) => {
    expect(() => parseListQuery(`http://x?limit=${limit}`, contract)).toThrow(ApiError);
    try {
      parseListQuery(`http://x?limit=${limit}`, contract);
    } catch (error) {
      expect(error).toMatchObject({ status: 400, code: "invalid_limit" });
    }
  });

  it("rejects a negative or non-integer offset", () => {
    expect(() => parseListQuery("http://x?offset=-1", contract)).toThrow(ApiError);
    expect(() => parseListQuery("http://x?offset=1.2", contract)).toThrow(ApiError);
  });

  it("rejects an unknown sort key instead of silently using the default", () => {
    expect(() => parseListQuery("http://x?sort=password", contract)).toThrow(ApiError);
    try {
      parseListQuery("http://x?sort=password", contract);
    } catch (error) {
      expect(error).toMatchObject({ status: 400, code: "invalid_sort" });
    }
  });

  it("rejects an unknown order", () => {
    expect(() => parseListQuery("http://x?order=random", contract)).toThrow(ApiError);
  });

  it("accepts a URL object", () => {
    expect(parseListQuery(new URL("http://x?limit=10"), contract).limit).toBe(10);
  });
});
