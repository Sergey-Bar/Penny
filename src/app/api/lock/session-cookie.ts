import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/server/lib/app-lock";

/** HttpOnly, SameSite=Strict, Secure over https. No Max-Age: the server-side idle expiry is what counts. */
export function withSession(
  res: NextResponse,
  request: Request,
  token: string | null,
): NextResponse {
  // TLS may terminate at a reverse proxy (Tailscale Serve/Cloudflare), where the hop to Next is
  // plain HTTP. The forwarded protocol keeps the session cookie Secure for a remote unlock.
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const secure = new URL(request.url).protocol === "https:" || forwarded === "https";
  res.cookies.set(SESSION_COOKIE, token ?? "", {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    ...(token ? {} : { maxAge: 0 }),
  });
  return res;
}
