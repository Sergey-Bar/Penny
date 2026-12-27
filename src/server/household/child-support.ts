import "server-only";

import {
  addChildSupportPayment as addChildSupportPaymentRepo,
  createChildSupport as createChildSupportRepo,
  deleteChildSupport as deleteChildSupportRepo,
  listChildSupport as listChildSupportRepo,
  type ChildSupportArrangement,
  type ChildSupportInput,
  type ChildSupportPaymentInput,
} from "@penny/db";
import { israelToday } from "@/lib/dates";
import { requireV3Database } from "@/server/v3/db";

export type { ChildSupportArrangement, ChildSupportInput, ChildSupportPaymentInput };

export async function listChildSupport(
  workspaceId: number,
  throughDate = israelToday(),
): Promise<ChildSupportArrangement[]> {
  return listChildSupportRepo(requireV3Database(), String(workspaceId), throughDate);
}

export async function createChildSupport(
  workspaceId: number,
  input: ChildSupportInput,
): Promise<ChildSupportArrangement | null> {
  return createChildSupportRepo(requireV3Database(), String(workspaceId), input);
}

export async function deleteChildSupport(workspaceId: number, id: number): Promise<boolean> {
  return deleteChildSupportRepo(requireV3Database(), String(workspaceId), id);
}

export async function addChildSupportPayment(
  workspaceId: number,
  supportId: number,
  input: ChildSupportPaymentInput,
): Promise<boolean> {
  return addChildSupportPaymentRepo(requireV3Database(), String(workspaceId), supportId, input);
}
