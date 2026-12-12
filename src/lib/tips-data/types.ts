import type { TipCategory, TipTrigger } from "../tips-types";

export type Row = [
  string,
  TipCategory,
  TipTrigger[],
  string | null,
  string,
  string,
  string,
  string,
];
