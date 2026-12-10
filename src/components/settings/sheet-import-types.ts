export interface SheetContext {
  accounts: { accountNumber: string; provider: string; label: string | null }[];
  categories: { id: number; name: string; kind: string; color: string | null }[];
  members: { id: string; name: string }[];
  tags: string[];
}

export const NONE = "__none__";
export const SHARED = "shared";
export const CELL =
  "h-8 w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 text-footnote outline-none focus-visible:border-primary focus-visible:bg-background";
export const shortDate = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "");
