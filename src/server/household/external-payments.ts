import "server-only";

import {
  createExternalPayment as createExternalPaymentRepo,
  deleteExternalPayment as deleteExternalPaymentRepo,
  externalPaymentSummary as externalPaymentSummaryRepo,
  listExternalPayments as listExternalPaymentsRepo,
  type ExternalPayment,
  type ExternalPaymentInput,
  type ExternalPaymentSummary,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { ExternalPayment, ExternalPaymentInput, ExternalPaymentSummary };

export async function listExternalPayments(workspaceId: number): Promise<ExternalPayment[]> {
  return listExternalPaymentsRepo(requireV3Database(), String(workspaceId));
}

export async function createExternalPayment(
  workspaceId: number,
  input: ExternalPaymentInput,
): Promise<ExternalPayment | null> {
  return createExternalPaymentRepo(requireV3Database(), String(workspaceId), input);
}

export async function deleteExternalPayment(workspaceId: number, id: number): Promise<boolean> {
  return deleteExternalPaymentRepo(requireV3Database(), String(workspaceId), id);
}

export async function externalPaymentSummary(workspaceId: number): Promise<ExternalPaymentSummary> {
  return externalPaymentSummaryRepo(requireV3Database(), String(workspaceId));
}
