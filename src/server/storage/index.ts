import "server-only";

import { requireV3Database, v3Database } from "@/server/v3/db";
import { runtimeProfile } from "@/server/runtime/profile";
import { createStoragePort, type StoragePort } from "./port";
import type { EnvLike } from "@/lib/runtime-profile";

export * from "./port";

/** The runtime storage port: PostgreSQL in cloud, filesystem (or opt-in PostgreSQL) locally. */
export function getStoragePort(env: EnvLike = process.env): StoragePort {
  const profile = runtimeProfile(env);
  if (profile === "cloud") {
    return createStoragePort({ profile, client: requireV3Database(), env });
  }
  const client = v3Database();
  return createStoragePort({ profile, client, env });
}
