/**
 * Chooses the workspace a server page should render. A signed-in member may use the requested
 * cookie workspace only when they belong to it; otherwise fall back to their default workspace.
 * The access-disabled (single-user) mode keeps the configured workspace.
 */
export interface WorkspaceChoiceInput {
  cookie: number;
  env: number;
  defaultWorkspace: number | null;
  hasUser: boolean;
  isAdmin: boolean;
  isMember: (workspace: number) => boolean;
}

export function chooseWorkspaceId(input: WorkspaceChoiceInput): number {
  const fallback = input.defaultWorkspace ?? input.env ?? 1;
  const requested =
    Number.isSafeInteger(input.cookie) && input.cookie > 0 ? input.cookie : fallback;
  if (!input.hasUser) return requested || 1;
  if (input.isAdmin || input.isMember(requested)) return requested;
  return fallback || 1;
}
