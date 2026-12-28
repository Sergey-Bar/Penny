import { NextResponse } from "next/server";
import {
  CLOUD_UNSUPPORTED,
  profileCapabilities,
  resolveProfileName,
  type RuntimeProfile,
} from "@/lib/runtime-profile";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/** Runtime profile and the capabilities the UI/API may expose for this build. */
export const GET = defineRoute({
  route: "v3/capabilities",
  method: "GET",
  workspace: "none",
  requiresDatabase: false,
  handler: async () => {
    let profile: RuntimeProfile;
    try {
      profile = resolveProfileName(process.env);
    } catch (error) {
      return NextResponse.json(
        {
          error: "Invalid runtime profile configuration",
          code:
            error instanceof Error
              ? ((error as { code?: string }).code ?? "invalid_profile")
              : "invalid_profile",
        },
        { status: 503 },
      );
    }
    return NextResponse.json({
      profile,
      capabilities: profileCapabilities(profile),
      cloudUnsupported: profile === "cloud" ? CLOUD_UNSUPPORTED : null,
    });
  },
});
