/**
 * Export-file presets for the partnership/import-only providers.
 *
 * A provider with no personal API must still have a working action: download the export from the
 * provider and import it here. Each row names the columns and the provider's own export guide.
 */
import type { AppImportPreset } from "./app-presets";

export interface ProviderImportGuide {
  providerId: string;
  /** The exact file the user downloads from the provider's site. */
  exportName: string;
  guideUrl: string;
  preset: AppImportPreset;
}

export const PROVIDER_IMPORT_GUIDES: ProviderImportGuide[] = [
  {
    providerId: "feezback",
    exportName: "Transactions CSV",
    guideUrl: "https://docs.feezback.com/docs/introduction-to-open-banking-data",
    preset: {
      id: "israeli-template",
      label: "Feezback export",
      kind: "app",
      dateOrder: "dmy",
      signConvention: "negativeExpense",
      columns: {
        date: ["date", "תאריך"],
        description: ["description", "merchant", "תיאור"],
        amount: ["amount", "סכום"],
        category: ["category", "קטגוריה"],
        memo: ["memo", "note", "הערה"],
        account: ["account", "חשבון"],
      },
    },
  },
  {
    providerId: "finanda",
    exportName: "Transactions CSV",
    guideUrl: "https://docs.finanda.com",
    preset: {
      id: "israeli-template",
      label: "Finanda export",
      kind: "app",
      dateOrder: "dmy",
      signConvention: "negativeExpense",
      columns: {
        date: ["date", "תאריך"],
        description: ["description", "תיאור"],
        amount: ["amount", "סכום"],
        category: ["category", "קטגוריה"],
        memo: ["memo", "הערה"],
        account: ["account", "חשבון"],
      },
    },
  },
  {
    providerId: "riseup",
    exportName: "RiseUp export",
    guideUrl: "https://www.letsriseup.com/riseup-data-connectivity-aggregation",
    preset: {
      id: "israeli-template",
      label: "RiseUp export",
      kind: "app",
      dateOrder: "dmy",
      signConvention: "negativeExpense",
      columns: {
        date: ["date", "תאריך"],
        description: ["description", "תיאור"],
        amount: ["amount", "סכום"],
        category: ["category", "קטגוריה"],
        memo: ["memo", "הערה"],
        account: ["account", "חשבון"],
      },
    },
  },
  {
    providerId: "familybiz",
    exportName: "FamilyBiz export",
    guideUrl: "https://www.familybiz.co.il/",
    preset: {
      id: "israeli-template",
      label: "FamilyBiz export",
      kind: "app",
      dateOrder: "dmy",
      signConvention: "negativeExpense",
      columns: {
        date: ["date", "תאריך"],
        description: ["description", "תיאור"],
        amount: ["amount", "סכום"],
        category: ["category", "קטגוריה"],
        memo: ["memo", "הערה"],
        account: ["account", "חשבון"],
      },
    },
  },
];

export function providerImportGuide(providerId: string): ProviderImportGuide | null {
  return PROVIDER_IMPORT_GUIDES.find((guide) => guide.providerId === providerId) ?? null;
}
