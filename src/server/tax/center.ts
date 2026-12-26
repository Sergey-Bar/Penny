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
import { requireV3Database } from "@/server/v3/db";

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
  return listTaxLotsRepo(requireV3Database(), String(workspaceId));
}

export async function createTaxLot(
  workspaceId: number,
  input: TaxLotInput,
): Promise<TaxLot | null> {
  return createTaxLotRepo(requireV3Database(), String(workspaceId), input);
}

/** FIFO: a sale consumes the oldest open lots of the same name/symbol first. */
export async function sellTaxLots(
  workspaceId: number,
  input: TaxSaleInput,
): Promise<{ sales: TaxSale[]; unallocated: number } | null> {
  return sellTaxLotsRepo(requireV3Database(), String(workspaceId), input);
}

export async function listTaxSales(workspaceId: number): Promise<TaxSale[]> {
  return listTaxSalesRepo(requireV3Database(), String(workspaceId));
}

export async function listTaxDividends(workspaceId: number): Promise<TaxDividend[]> {
  return listTaxDividendsRepo(requireV3Database(), String(workspaceId));
}

export async function createTaxDividend(
  workspaceId: number,
  input: TaxDividendInput,
): Promise<TaxDividend | null> {
  return createTaxDividendRepo(requireV3Database(), String(workspaceId), input);
}

export async function taxSummary(workspaceId: number): Promise<TaxSummary> {
  return taxSummaryRepo(requireV3Database(), String(workspaceId));
}
