import fs from "node:fs";
import path from "node:path";
import {
  buildExitBundle,
  completeExportJob,
  failExportJob,
  listExportJobs,
  markExportJobRunning,
  sha256Hex,
  type ExportBundlePayload,
  type ExportJob,
  type SqlClient,
} from "@penny/db";
import { pennyEnv } from "@/lib/legacy-names";
import { redact } from "@/server/lib/redact";

const SAFE_FILE_NAME = /^penny-exit-\d+-\d{4}-\d{2}-\d{2}-\d+\.json$/;
const KEEP_BUNDLES_PER_WORKSPACE = 3;

function baseDataDir(): string {
  const configured = pennyEnv("DATA_DIR");
  if (configured) return path.resolve(configured);
  if (process.env.VERCEL) return "/tmp/penny-demo";
  return path.join(process.cwd(), "data");
}

/** Where serialized Exit bundles live, next to the backup directory on the data volume. */
export function exportStorageDir(): string {
  return path.join(baseDataDir(), "exports", "v3");
}

/** Resolves a bundle file name inside the export directory; anything else is refused. */
export function exportFilePath(fileName: string): string | null {
  if (!SAFE_FILE_NAME.test(fileName)) return null;
  return path.join(exportStorageDir(), fileName);
}

export function exitBundleFileName(workspaceId: string, jobId: number, date: string): string {
  return `penny-exit-${workspaceId}-${date}-${jobId}.json`;
}

async function pruneOldBundles(
  client: SqlClient,
  workspaceId: string,
  currentJobId: number,
): Promise<void> {
  const done = (await listExportJobs(client, workspaceId, 50)).filter(
    (job) => job.status === "done" && job.fileName && job.id !== currentJobId,
  );
  for (const old of done.slice(KEEP_BUNDLES_PER_WORKSPACE - 1)) {
    const file = old.fileName ? exportFilePath(old.fileName) : null;
    if (file) fs.rmSync(file, { force: true });
  }
}

/**
 * Worker handler for `export_bundle`: marks the job running, writes the Exit bundle atomically
 * (mode 0600), records its checksum and manifest, keeps the three newest bundles and records any
 * failure on the job before rethrowing so pg-boss can retry. Idempotent for an already-done job.
 */
export async function runExitBundleJob(
  client: SqlClient,
  payload: ExportBundlePayload,
): Promise<ExportJob | null> {
  const running = await markExportJobRunning(client, payload.workspaceId, payload.jobId);
  if (!running) return null;
  const actor = payload.requestedBy ?? "system";
  try {
    const bundle = await buildExitBundle(client, payload.workspaceId, actor);
    const body = JSON.stringify(bundle);
    const digest = sha256Hex(body);
    const fileName = exitBundleFileName(
      payload.workspaceId,
      payload.jobId,
      bundle.manifest.exportedAt.slice(0, 10),
    );
    const dir = exportStorageDir();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const target = path.join(dir, fileName);
    const temp = `${target}.tmp`;
    fs.writeFileSync(temp, body, { encoding: "utf8", mode: 0o600 });
    fs.renameSync(temp, target);
    const done = await completeExportJob(client, payload.workspaceId, payload.jobId, {
      fileName,
      sizeBytes: Buffer.byteLength(body, "utf8"),
      sha256: digest,
      manifest: bundle.manifest,
      actor,
    });
    await pruneOldBundles(client, payload.workspaceId, payload.jobId);
    return done;
  } catch (error) {
    const message = redact(error instanceof Error ? error.message : String(error));
    await failExportJob(client, payload.workspaceId, payload.jobId, message).catch(() => null);
    throw error;
  }
}
