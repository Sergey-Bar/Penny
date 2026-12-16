import "server-only";

import { cookies, headers } from "next/headers";
import { chooseWorkspaceId } from "@penny/db";
import { WORKSPACE_COOKIE } from "@/lib/workspace-cookie";
import { currentUser, defaultWorkspace, membership } from "@/server/lib/user-access";

/**
 * The workspace a v3 server page may render. A signed-in member uses the cookie workspace only when
 * they belong to it; otherwise the default workspace. Access-disabled mode keeps the configured one.
 */
export async function pageWorkspaceId(): Promise<string> {
  const user = currentUser(
    new Request("http://localhost", { headers: new Headers(await headers()) }),
  );
  return String(
    chooseWorkspaceId({
      cookie: Number((await cookies()).get(WORKSPACE_COOKIE)?.value),
      env: Number(process.env.PENNY_WORKSPACE_ID ?? 1),
      defaultWorkspace: user ? defaultWorkspace(user) : null,
      hasUser: user !== null,
      isAdmin: user?.isAdmin === true,
      isMember: (ws) => (user ? membership(user, ws) !== null : false),
    }),
  );
}
