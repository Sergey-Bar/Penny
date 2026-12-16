import { z } from "zod";
import { apiErrorSchema } from "./errors";

export const deviceSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().regex(/^\d+$/),
  name: z.string().min(1).max(100),
  platform: z.enum(["ios", "android", "desktop", "web"]),
  keyId: z.string().min(1).max(100),
  createdAt: z.string().datetime(),
  lastSeenAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
});

export const syncChangeSchema = z.object({
  entityType: z.string().min(1).max(64),
  entityId: z.string().min(1).max(128),
  baseVersion: z.number().int().nonnegative(),
  version: z.number().int().positive(),
  op: z.enum(["upsert", "delete"]),
  payload: z.record(z.string(), z.unknown()).nullable(),
  idempotencyKey: z.string().min(8).max(200),
});

export const syncPushRequestSchema = z.object({
  deviceId: z.string().uuid(),
  changes: z.array(syncChangeSchema).min(1).max(500),
});

export const syncChangeResultSchema = z.object({
  idempotencyKey: z.string(),
  status: z.enum(["applied", "review", "rejected"]),
  seq: z.string().regex(/^\d+$/).optional(),
  conflictId: z.string().uuid().optional(),
  error: apiErrorSchema.optional(),
});

export const syncPushResponseSchema = z.object({
  results: z.array(syncChangeResultSchema),
  cursor: z.string().regex(/^\d+$/),
});

export const syncRecordSchema = z.object({
  seq: z.string().regex(/^\d+$/),
  entityType: z.string(),
  entityId: z.string(),
  version: z.number().int().positive(),
  op: z.enum(["upsert", "delete"]),
  payload: z.record(z.string(), z.unknown()).nullable(),
});

export const syncPullResponseSchema = z.object({
  records: z.array(syncRecordSchema),
  cursor: z.string().regex(/^\d+$/),
  hasMore: z.boolean(),
});

export const syncConflictSchema = z.object({
  id: z.string().uuid(),
  deviceId: z.string().uuid().nullable(),
  entityType: z.string(),
  entityId: z.string(),
  baseVersion: z.number().int().nonnegative(),
  serverVersion: z.number().int().nonnegative(),
  op: z.enum(["upsert", "delete"]),
  payload: z.record(z.string(), z.unknown()).nullable(),
  reason: z.string(),
  status: z.enum(["open", "resolved", "rejected"]),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
});

export const syncConflictResolutionSchema = z.object({
  resolution: z.enum(["accept_local", "keep_server"]),
});

export const syncConflictResolutionResultSchema = z.object({
  conflictId: z.string().uuid(),
  status: z.enum(["resolved", "rejected"]),
  seq: z.string().regex(/^\d+$/).optional(),
  version: z.number().int().positive().optional(),
});

export const deviceCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  platform: z.enum(["ios", "android", "desktop", "web"]),
});

export type SyncChangeDto = z.infer<typeof syncChangeSchema>;
export type SyncPushRequest = z.infer<typeof syncPushRequestSchema>;
export type SyncPushResponse = z.infer<typeof syncPushResponseSchema>;
export type SyncPullResponse = z.infer<typeof syncPullResponseSchema>;
export type SyncConflictDto = z.infer<typeof syncConflictSchema>;
export type SyncConflictResolution = z.infer<typeof syncConflictResolutionSchema>;
export type SyncConflictResolutionResult = z.infer<typeof syncConflictResolutionResultSchema>;
export type DeviceCreateInput = z.infer<typeof deviceCreateSchema>;
