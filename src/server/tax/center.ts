import "server-only";

import {
  createTaxDividend as createTaxDividendRepo,
  createTaxLot as createTaxLotRepo,
  listTaxDividends as listTaxDividendsRepo,
  listTaxLots as listTaxLotsRepo,
  listTaxSales as listTaxSalesRepo,
  sellTaxLots as sellTaxLotsRepo,
  taxSummary as taxSummaryRepo,
  type TaxDividend,
  type TaxDividendInput,
  type TaxLot,
  type TaxLotInput,
  type TaxSale,
  type TaxSaleInput,
  type TaxSummary,
} from "@penny/db";
import { v3Database } from "@/server/v3/db";
import * as legacy from "./center-legacy";

export type {
  TaxDividend,
  TaxDividendInput,
  TaxLot,
  TaxLotInput,
  TaxSale,
  TaxSaleInput,
  TaxSummary,
};

export async function listTaxLots(workspaceId: number): Promise<TaxLot[]> {
  const client = v3Database();
  return client ? listTaxLotsRepo(client, String(workspaceId)) : legacy.listTaxLots(workspaceId);
}

export async function createTaxLot(
  workspaceId: number,
  input: TaxLotInput,
): Promise<TaxLot | null> {
  const client = v3Database();
  return client
    ? createTaxLotRepo(client, String(workspaceId), input)
    : legacy.createTaxLot(workspaceId, input);
}

/** FIFO: a sale consumes the oldest open lots of the same name/symbol first. */
export async function sellTaxLots(
  workspaceId: number,
  input: TaxSaleInput,
): Promise<{ sales: TaxSale[]; unallocated: number } | null> {
  const client = v3Database();
  return client
    ? sellTaxLotsRepo(client, String(workspaceId), input)
    : legacy.sellTaxLots(workspaceId, input);
}

export async function listTaxSales(workspaceId: number): Promise<TaxSale[]> {
  const client = v3Database();
  return client ? listTaxSalesRepo(client, String(workspaceId)) : legacy.listTaxSales(workspaceId);
}

export async function listTaxDividends(workspaceId: number): Promise<TaxDividend[]> {
  const client = v3Database();
  return client
    ? listTaxDividendsRepo(client, String(workspaceId))
    : legacy.listTaxDividends(workspaceId);
}

export async function createTaxDividend(
  workspaceId: number,
  input: TaxDividendInput,
): Promise<TaxDividend | null> {
  const client = v3Database();
  return client
    ? createTaxDividendRepo(client, String(workspaceId), input)
    : legacy.createTaxDividend(workspaceId, input);
}

export async function taxSummary(workspaceId: number): Promise<TaxSummary> {
  const client = v3Database();
  return client ? taxSummaryRepo(client, String(workspaceId)) : legacy.taxSummary(workspaceId);
}
