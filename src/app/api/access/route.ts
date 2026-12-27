import { errorResponse, handle } from "@/server/lib/api-error";
import { handlePlatformAccessGet, handlePlatformAccessPost } from "@/server/v3/auth/access-service";
import type { NextResponse } from "next/server";

export const GET = handle("access", async (request: Request): Promise<NextResponse> => {
  return handlePlatformAccessGet(request);
});

export const POST = handle("access", async (request: Request): Promise<NextResponse> => {
  try {
    return await handlePlatformAccessPost(request);
  } catch (error) {
    return errorResponse("access", error);
  }
});
