/** Trusted request headers the proxy sets after authenticating a request. */
export const AUTH_ACCESS_HEADER = "x-penny-access";
export const AUTH_USER_HEADER = "x-penny-user";
export const AUTH_USER_NAME_HEADER = "x-penny-user-name";
export const AUTH_USERNAME_HEADER = "x-penny-user-username";
export const AUTH_USER_ADMIN_HEADER = "x-penny-user-admin";
export const AUTH_ROLE_HEADER = "x-penny-role";
export const AUTH_WORKSPACE_HEADER = "x-workspace-id";

export const AUTH_HEADERS = [
  AUTH_ACCESS_HEADER,
  AUTH_USER_HEADER,
  AUTH_USER_NAME_HEADER,
  AUTH_USERNAME_HEADER,
  AUTH_USER_ADMIN_HEADER,
  AUTH_ROLE_HEADER,
] as const;

export function clearAuthHeaders(headers: Headers): void {
  for (const name of AUTH_HEADERS) headers.delete(name);
}

export function setAuthHeaders(
  headers: Headers,
  input: {
    enabled: boolean;
    user: { id: number; name: string; username: string; isAdmin: boolean } | null;
    workspaceId: string | null;
    role: string | null;
  },
): void {
  headers.set(AUTH_ACCESS_HEADER, input.enabled ? "1" : "0");
  if (input.workspaceId) headers.set(AUTH_WORKSPACE_HEADER, input.workspaceId);
  if (input.user) {
    headers.set(AUTH_USER_HEADER, String(input.user.id));
    headers.set(AUTH_USER_NAME_HEADER, encodeURIComponent(input.user.name));
    headers.set(AUTH_USERNAME_HEADER, input.user.username);
    headers.set(AUTH_USER_ADMIN_HEADER, input.user.isAdmin ? "1" : "0");
    headers.set(AUTH_ROLE_HEADER, input.role ?? (input.user.isAdmin ? "admin" : "viewer"));
  }
}

export function readAuthUser(headers: Headers): {
  id: number;
  name: string;
  username: string;
  isAdmin: boolean;
  workspaceId: number | null;
  role: "admin" | "editor" | "viewer" | null;
} | null {
  const rawId = headers.get(AUTH_USER_HEADER);
  if (!rawId) return null;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  let name = "";
  const rawName = headers.get(AUTH_USER_NAME_HEADER) ?? "";
  try {
    name = decodeURIComponent(rawName);
  } catch {
    name = rawName;
  }
  const workspaceId = Number(headers.get(AUTH_WORKSPACE_HEADER));
  const role = headers.get(AUTH_ROLE_HEADER);
  return {
    id,
    name,
    username: headers.get(AUTH_USERNAME_HEADER) ?? "",
    isAdmin: headers.get(AUTH_USER_ADMIN_HEADER) === "1",
    workspaceId: Number.isSafeInteger(workspaceId) && workspaceId > 0 ? workspaceId : null,
    role: role === "admin" || role === "editor" || role === "viewer" ? role : null,
  };
}

export function requestAccessEnabled(request: Request): boolean {
  return request.headers.get(AUTH_ACCESS_HEADER) === "1";
}
