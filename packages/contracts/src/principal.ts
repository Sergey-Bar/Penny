import { z } from "zod";

export const PRINCIPAL_TYPES = ["user", "device", "local"] as const;
export type PrincipalType = (typeof PRINCIPAL_TYPES)[number];

export const WORKSPACE_ROLES = ["admin", "editor", "viewer"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const workspaceIdSchema = z.string().regex(/^\d{1,19}$/);

export const principalSchema = z.object({
  type: z.enum(PRINCIPAL_TYPES),
  id: z.string().min(1).max(128),
  userId: z.number().int().positive().optional(),
  deviceId: z.string().uuid().optional(),
  isAdmin: z.boolean().default(false),
  scopes: z.array(z.string().min(1).max(64)).optional(),
});

export const workspaceContextSchema = z.object({
  workspaceId: workspaceIdSchema,
  role: z.enum(WORKSPACE_ROLES),
  principal: principalSchema,
  requestId: z.string().min(1).max(128),
});

export type Principal = z.infer<typeof principalSchema>;
export type WorkspaceContext = z.infer<typeof workspaceContextSchema>;
export type WorkspaceContextDto = z.infer<typeof workspaceContextSchema>;
