import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/server/lib/app-lock";
import { requestIsHttps } from "@/server/lib/trusted-proxy";

/** HttpOnly, SameSite=Strict, Secure over https. No Max-Age: the server-side idle expiry is what counts. */
export function withSession(
  res: NextResponse,
  request: Request,
  token: string | null,
): NextResponse {
  // TLS may terminate at a reverse proxy (Tailscale Serve/Cloudflare), where the hop to Next is
  // plain HTTP. Only a trusted proxy hop keeps the session cookie Secure; never a bare header.
  const secure = requestIsHttps(request);
  res.cookies.set(SESSION_COOKIE, token ?? "", {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    ...(token ? {} : { maxAge: 0 }),
  });
  return res;
}
