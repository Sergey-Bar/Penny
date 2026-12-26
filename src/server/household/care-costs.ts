import "server-only";

import {
  careSummary as careSummaryRepo,
  createCareCost as createCareCostRepo,
  deleteCareCost as deleteCareCostRepo,
  listCareCosts as listCareCostsRepo,
  type CareCost,
  type CareCostInput,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { CareCost, CareCostInput };

export async function listCareCosts(workspaceId: number): Promise<CareCost[]> {
  return listCareCostsRepo(requireV3Database(), String(workspaceId));
}

export async function createCareCost(
  workspaceId: number,
  input: CareCostInput,
): Promise<CareCost | null> {
  return createCareCostRepo(requireV3Database(), String(workspaceId), input);
}

export async function deleteCareCost(workspaceId: number, id: number): Promise<boolean> {
  return deleteCareCostRepo(requireV3Database(), String(workspaceId), id);
}

export interface CareSummary {
  total: number;
  benefit: number;
  outOfPocket: number;
  byCategory: { category: string; total: number; outOfPocket: number }[];
}

export async function careSummary(workspaceId: number): Promise<CareSummary> {
  return careSummaryRepo(requireV3Database(), String(workspaceId));
}
