import { hapoalimChannel, usesHapoalimSms } from "@/server/sync/hapoalim-sms";
import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  getBankCredentials,
  getRequiresManualTwoFactor,
} from "@/server/db/queries/bank-credentials";
import { visibleCredentialMeta } from "@/server/lib/credential-access";
import { getWorkspaceSetting } from "@/server/db/queries/settings";
import { scrapeBankIsolated } from "@/server/scrapers/isolate";
import { connectOpenBanking } from "@/server/open-banking/client";
import { connectWise } from "@/server/wise/client";
import { BANK_PROVIDERS, type BankProvider } from "@/lib/types";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";
import { demoBlockedResponse, demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { tryAcquireSync } from "@/server/sync/lock";

export const POST = handle("setup/bank/test", async (request: Request) => {
  const blocked = demoBlockedResponse();
  if (blocked) return blocked;

  const workspaceId = getWorkspaceIdFromRequest(request);
  const demoBlocked = demoWorkspaceBlockedResponse(workspaceId);
  if (demoBlocked) return demoBlocked;
  const body = (await readJson(request)) as {
    provider?: unknown;
    credentialId?: unknown;
    credentials?: unknown;
    requiresManualTwoFactor?: unknown;
  };

  const credentialId =
    body.credentialId === undefined
      ? undefined
      : (safePositiveInt(body.credentialId) ?? Number.NaN);
  if (credentialId !== undefined && Number.isNaN(credentialId))
    return NextResponse.json({ success: false, message: "Invalid credential" }, { status: 400 });

  const meta =
    credentialId !== undefined
      ? await visibleCredentialMeta(request, workspaceId, credentialId)
      : null;
  if (credentialId !== undefined && !meta) {
    return NextResponse.json({ success: false, message: "Credential not found" }, { status: 404 });
  }
  if (!meta && typeof body.provider !== "string") {
    return NextResponse.json({ success: false, message: "Missing provider" }, { status: 400 });
  }
  // An existing credential owns its provider; the request cannot switch it to another bank.
  const provider = meta?.provider ?? (body.provider as string);
  if (!BANK_PROVIDERS.some((b) => b.id === provider)) {
    return NextResponse.json({ success: false, message: "Unknown provider" }, { status: 400 });
  }

  if (
    body.credentials !== undefined &&
    (typeof body.credentials !== "object" || Array.isArray(body.credentials))
  )
    return NextResponse.json({ success: false, message: "Invalid credentials" }, { status: 400 });

  const supplied =
    body.credentials && typeof body.credentials === "object"
      ? Object.fromEntries(
          Object.entries(body.credentials as Record<string, unknown>).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        )
      : null;
  const credentials =
    supplied ?? (credentialId !== undefined ? getBankCredentials(workspaceId, credentialId) : null);

  if (!credentials) {
    return NextResponse.json(
      { success: false, message: "No credentials found for this account" },
      { status: 400 },
    );
  }

  const manualTwoFactor =
    credentialId !== undefined
      ? getRequiresManualTwoFactor(workspaceId, credentialId)
      : usesHapoalimSms(provider, body.requiresManualTwoFactor === true);
  const sms = usesHapoalimSms(provider, manualTwoFactor);
  // Never enroll or reuse device state on a test with browser-supplied fields.
  const saved =
    !supplied && credentialId !== undefined ? { id: credentialId, credentials } : undefined;
  const channel = sms ? hapoalimChannel(request, workspaceId, saved) : undefined;
  if (sms && !channel)
    return NextResponse.json(
      { success: false, message: "Start verification in Penny." },
      { status: 400 },
    );

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  // A test is a real login. Two logins to one bank at the same moment can get the account flagged.
  const release = await tryAcquireSync("manual");
  if (!release) {
    return NextResponse.json(
      { success: false, message: "A sync is running. Try the test again when it finishes." },
      { status: 409 },
    );
  }
  let result;
  try {
    result =
      provider === "openBanking"
        ? await connectOpenBanking(credentials, sevenDaysAgo)
        : provider === "wise"
          ? await connectWise(credentials, sevenDaysAgo)
          : await scrapeBankIsolated({
              workspaceId,
              provider: provider as BankProvider,
              credentials,
              startDate: sevenDaysAgo,
              manualTwoFactor,
              ...(channel ? { hapoalimSms: channel } : {}),
              workspaceShowBrowser:
                getWorkspaceSetting(workspaceId, "scraper_show_browser") === "true",
            });
  } finally {
    await release();
  }

  if (!result.success) {
    return NextResponse.json({
      success: false,
      message: result.errorMessage ?? "Connection test failed",
    });
  }

  return NextResponse.json({
    success: true,
    message: "Connection successful",
    accountsFound: result.accounts.length,
  });
});
