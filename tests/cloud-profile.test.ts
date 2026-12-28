import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLOUD_UNSUPPORTED,
  ProfileConfigError,
  cloudConfigIssues,
  profileCapabilities,
  resolveProfileName,
} from "@/lib/runtime-profile";
import {
  LocalFileStore,
  MAX_STORAGE_CHUNK_BYTES,
  StorageError,
  createStoragePort,
} from "@/server/storage/port";
import { runtimeCapabilities, runtimeProfile, unsupportedInCloud } from "@/server/runtime/profile";
import { GET as cronGet } from "@/app/api/v3/cron/route";

const validCloudEnv = {
  PENNY_PROFILE: "cloud",
  PENNY_DATABASE_APP_URL:
    "postgresql://penny_app:secret@ep-demo-pooler.region.aws.neon.tech/penny?sslmode=verify-full",
  PENNY_DATA_KEY: "a".repeat(32),
  PENNY_CRON_SECRET: "cron-secret-value",
};

describe("runtime profile resolver", () => {
  it("defaults to server, accepts the three profiles and rejects unknown names", () => {
    expect(resolveProfileName({})).toBe("server");
    expect(resolveProfileName({ PENNY_PROFILE: "desktop" })).toBe("desktop");
    expect(resolveProfileName({ PENNY_PROFILE: "server" })).toBe("server");
    expect(resolveProfileName({ PENNY_PROFILE: "cloud" })).toBe("cloud");
    try {
      resolveProfileName({ PENNY_PROFILE: "tablet" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ProfileConfigError);
      expect((error as ProfileConfigError).code).toBe("invalid_profile");
    }
  });

  it("gives cloud a deliberately limited capability surface", () => {
    const cloud = profileCapabilities("cloud");
    expect(cloud).toMatchObject({
      bankScraping: false,
      bots: false,
      localAi: false,
      pgDumpBackup: false,
      filesystemStorage: false,
      postgresStorage: true,
      localWorker: false,
      cronWorker: true,
      authAlwaysRequired: true,
    });
    expect(profileCapabilities("desktop")).toMatchObject({
      bankScraping: true,
      embeddedPostgres: true,
      filesystemStorage: true,
      localWorker: true,
    });
    expect(runtimeCapabilities({ PENNY_PROFILE: "server" }).pgDumpBackup).toBe(true);
  });

  it("fails fast on incomplete or unsafe cloud configuration", () => {
    expect(cloudConfigIssues(validCloudEnv)).toEqual([]);
    expect(runtimeProfile(validCloudEnv)).toBe("cloud");
    const codes = cloudConfigIssues({
      PENNY_PROFILE: "cloud",
      VERCEL_ENV: "preview",
      PENNY_DATABASE_URL: "postgresql://owner:pw@ep-direct.region.aws.neon.tech/penny",
      PENNY_STORAGE: "local",
      PENNY_DATABASE_APP_URL: "postgresql://owner:pw@ep-direct.region.aws.neon.tech/penny",
    }).map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "cloud_preview_forbidden",
        "cloud_owner_url_present",
        "cloud_local_storage_forbidden",
        "cloud_database_tls_required",
        "cloud_database_role_required",
        "cloud_data_key_missing",
        "cloud_cron_secret_missing",
      ]),
    );
    expect(
      cloudConfigIssues({ ...validCloudEnv, PENNY_DATABASE_APP_URL: undefined }).map((i) => i.code),
    ).toContain("cloud_database_app_url_missing");
    expect(() => runtimeProfile({ PENNY_PROFILE: "cloud" })).toThrow(ProfileConfigError);
  });

  it("publishes Hebrew/English explanations for every unsupported cloud feature", () => {
    for (const info of Object.values(CLOUD_UNSUPPORTED)) {
      expect(info.code.startsWith("cloud_unsupported_")).toBe(true);
      expect(info.en.length).toBeGreaterThan(10);
      expect(info.he.length).toBeGreaterThan(5);
    }
    expect(unsupportedInCloud("bank_scraping")).toMatchObject({
      status: 501,
      code: "cloud_unsupported_bank_scraping",
    });
  });
});

describe("StoragePort", () => {
  it("stores, lists and deletes files on the local port and chunked uploads are resumable", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-storage-"));
    const store = new LocalFileStore(dir);
    const put = await store.put(1, "inbox/hello.txt", Buffer.from("hello"), {
      contentType: "text/plain",
    });
    expect(put).toMatchObject({ path: "inbox/hello.txt", size: 5, contentType: "text/plain" });
    expect((await store.get(1, "inbox/hello.txt"))?.toString()).toBe("hello");
    expect(await store.get(2, "inbox/hello.txt")).toBeNull();
    expect((await store.list(1, "inbox/")).map((file) => file.path)).toEqual(["inbox/hello.txt"]);

    const bytes = Buffer.from("chunked-content");
    const session = await store.beginUpload(1, {
      path: "receipts/r.pdf",
      sizeBytes: bytes.length,
      contentType: "application/pdf",
      encrypted: true,
    });
    expect(session.receivedBytes).toBe(0);
    const mid = await store.appendChunk(1, session.id, bytes.subarray(0, 7));
    expect(mid.receivedBytes).toBe(7);
    await store.appendChunk(1, session.id, bytes.subarray(7));
    const done = await store.completeUpload(1, session.id);
    expect(done).toMatchObject({
      size: bytes.length,
      encrypted: true,
      contentType: "application/pdf",
    });
    expect((await store.get(1, "receipts/r.pdf"))?.equals(bytes)).toBe(true);
    expect((await store.uploadStatus(1, session.id))?.status).toBe("complete");

    await expect(
      store.appendChunk(1, session.id, Buffer.alloc(MAX_STORAGE_CHUNK_BYTES + 1)),
    ).rejects.toMatchObject({ code: "storage_chunk_too_large" });
    await expect(store.put(1, "../escape.txt", Buffer.from("x"))).rejects.toMatchObject({
      code: "storage_path_invalid",
    });
    await expect(
      store.put(1, "too-big.bin", Buffer.alloc(41 * 1024 * 1024 + 1)),
    ).rejects.toMatchObject({ code: "storage_file_too_large" });
    expect(await store.delete(1, "inbox/hello.txt")).toBe(true);
    expect(await store.delete(1, "inbox/hello.txt")).toBe(false);
  });

  it("cloud never selects local storage and never accepts an owner-only profile", () => {
    expect(() =>
      createStoragePort({ profile: "cloud", client: null, env: { PENNY_STORAGE: "local" } }),
    ).toThrow(StorageError);
    expect(() => createStoragePort({ profile: "cloud", client: null, env: {} })).toThrow(
      StorageError,
    );
  });
});

describe("cloud cron route", () => {
  it("refuses non-cloud profiles and requires the cron secret in cloud", async () => {
    const before = { ...process.env };
    try {
      delete process.env.PENNY_PROFILE;
      Object.assign(process.env, { PENNY_PROFILE: "server" });
      const serverResponse = await cronGet(new Request("http://localhost/api/v3/cron"));
      expect(serverResponse.status).toBe(409);
      expect(await serverResponse.json()).toMatchObject({ code: "cron_not_supported" });

      Object.assign(process.env, validCloudEnv);
      const unauthorized = await cronGet(new Request("http://localhost/api/v3/cron"));
      expect(unauthorized.status).toBe(401);
      expect(await unauthorized.json()).toMatchObject({ code: "cron_unauthorized" });
    } finally {
      for (const key of Object.keys(process.env)) {
        if (!(key in before)) delete process.env[key];
      }
      Object.assign(process.env, before);
    }
  });
});
