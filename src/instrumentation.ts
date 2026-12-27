export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Desktop first-run: apply the v3 schema (and import a legacy v2 SQLite file) before any route.
  if (process.env.PENNY_V3_BOOTSTRAP === "1") {
    const { bootstrapV3 } = await import("@/server/v3/bootstrap");
    await bootstrapV3();
  }
  const { installProcessHandlers, runEach } = await import("@/server/lib/startup");
  installProcessHandlers();
  // The v3 runtime is PostgreSQL-only. Never mount the v2.2 SQLite scheduler, job worker, backup,
  // import, email or bot tasks here: they would open penny.db inside a v3 process. The v3 outbox
  // worker is a separate `v3:worker` process, and v3 startup only runs the bootstrap above.
  if (process.env.PENNY_V3 === "1") return;
  await runEach({
    keyFile: async () => (await import("@/server/lib/encryption")).checkKeyFileAtStartup(),
    scheduler: async () => (await import("@/server/sync/scheduler")).initScheduler(),
    jobWorker: async () => {
      const { registerAllJobHandlers } = await import("@/server/jobs/handlers");
      registerAllJobHandlers();
      const { initJobWorker } = await import("@/server/jobs/worker");
      await initJobWorker();
      const { initBackendSchedules } = await import("@/server/jobs/schedule");
      initBackendSchedules();
    },
    legacyExport: async () =>
      (await import("@/server/lib/legacy-export")).initLegacyExportSchedule(),
    folderImport: async () =>
      (await import("@/server/lib/folder-import")).initFolderImportSchedule(),
    autoBackup: async () => (await import("@/server/lib/auto-backup")).initAutoBackupSchedule(),
    emailIngest: async () => (await import("@/server/email/schedule")).initEmailIngestSchedule(),
    remoteAccess: async () => (await import("@/server/remote-access")).initRemoteAccess(),
    bot: async () => (await import("@/server/bot")).startBot(),
  });
}
