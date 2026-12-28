import { open, rm, type FileHandle } from "node:fs/promises";
import path from "node:path";
import { MAX_BACKUP_UPLOAD_BYTES } from "@/lib/backup-limits";
import { V3BackupError } from "@/server/v3/backup-error";

const MAX_HEADER_BYTES = 16 * 1024;
const MAX_FIELD_BYTES = 8 * 1024;

class BoundedStream {
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private buffer = Buffer.alloc(0);
  private ended = false;
  private received = 0;

  constructor(
    body: ReadableStream<Uint8Array>,
    private readonly maxBytes: number,
  ) {
    this.reader = body.getReader();
    // Prefix CRLF so the first boundary has the same "\r\n--boundary" shape as every later one.
    this.buffer = Buffer.from("\r\n");
  }

  private async pull(): Promise<boolean> {
    if (this.ended) return false;
    const { done, value } = await this.reader.read();
    if (done) {
      this.ended = true;
      return false;
    }
    this.received += value.byteLength;
    if (this.received > this.maxBytes) {
      await this.reader.cancel().catch(() => undefined);
      throw new V3BackupError("Backup file is too large", "backup_too_large", 413);
    }
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, value]) : Buffer.from(value);
    return true;
  }

  async ensure(bytes: number): Promise<boolean> {
    while (this.buffer.length < bytes && (await this.pull())) {
      // keep reading until enough bytes are buffered or the stream ends
    }
    return this.buffer.length >= bytes;
  }

  take(bytes: number): Buffer {
    const out = this.buffer.subarray(0, bytes);
    this.buffer = this.buffer.subarray(bytes);
    return out;
  }

  /** Reads a small header block ended by `terminator`, refusing blocks above `limit`. */
  async readUntil(terminator: Buffer, limit: number): Promise<Buffer | null> {
    for (;;) {
      const index = this.buffer.indexOf(terminator);
      if (index >= 0) {
        if (index > limit)
          throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
        const out = Buffer.from(this.buffer.subarray(0, index));
        this.buffer = this.buffer.subarray(index + terminator.length);
        return out;
      }
      if (this.buffer.length > limit)
        throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
      if (!(await this.pull())) return null;
    }
  }

  /**
   * Consumes bytes up to `delimiter`, passing data chunks to `onData` while keeping only the
   * delimiter-sized tail in memory. Returns false when the stream ends first.
   */
  async consumeUntil(
    delimiter: Buffer,
    onData: (chunk: Buffer) => Promise<void> | void,
  ): Promise<boolean> {
    const keep = delimiter.length - 1;
    for (;;) {
      const index = this.buffer.indexOf(delimiter);
      if (index >= 0) {
        if (index > 0) await onData(Buffer.from(this.buffer.subarray(0, index)));
        this.buffer = this.buffer.subarray(index + delimiter.length);
        return true;
      }
      const safe = Math.max(0, this.buffer.length - keep);
      if (safe > 0) {
        await onData(Buffer.from(this.buffer.subarray(0, safe)));
        this.buffer = this.buffer.subarray(safe);
      }
      if (!(await this.pull())) return false;
    }
  }

  async cancel(): Promise<void> {
    await this.reader.cancel().catch(() => undefined);
    this.reader.releaseLock();
  }

  release(): void {
    try {
      this.reader.releaseLock();
    } catch {
      // already released
    }
  }
}

export interface StoredUpload {
  filePath: string;
  fileSize: number;
  fields: Record<string, string>;
}

export interface StoreUploadOptions {
  maxBytes?: number;
  fileField?: string;
  /** Private directory the file is written into (created by the caller with 0700). */
  directory: string;
  fileName: string;
}

function dispositionValue(disposition: string, key: string): string | null {
  const match = new RegExp(`(?:^|;)\\s*${key}="([^"]*)"`, "i").exec(disposition);
  if (match) return match[1] ?? "";
  const unquoted = new RegExp(`(?:^|;)\\s*${key}=([^;\\s]+)`, "i").exec(disposition);
  return unquoted ? (unquoted[1] ?? null) : null;
}

/**
 * Streams a multipart/form-data upload to an owner-only file with a bounded parser. The file part
 * is written chunk by chunk and never buffered whole in memory; text fields are capped too.
 */
export async function storeMultipartUpload(
  request: Request,
  options: StoreUploadOptions,
): Promise<StoredUpload> {
  const maxBytes = options.maxBytes ?? MAX_BACKUP_UPLOAD_BYTES;
  const fileField = options.fileField ?? "file";
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const length = Number(declared);
    if (!Number.isFinite(length) || length < 0)
      throw new V3BackupError("Send the backup file as multipart form data", "bad_request", 400);
    if (length > maxBytes) {
      throw new V3BackupError("Backup file is too large", "backup_too_large", 413);
    }
  }
  const contentType = request.headers.get("content-type") ?? "";
  const boundaryMatch = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(
    contentType,
  );
  const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2];
  if (!boundary || !request.body) {
    throw new V3BackupError("Send the backup file as multipart form data", "bad_request", 400);
  }

  const stream = new BoundedStream(request.body, maxBytes);
  const filePath = path.join(options.directory, options.fileName);
  const delimiter = Buffer.from(`\r\n--${boundary}`);
  const headerTerminator = Buffer.from("\r\n\r\n");
  const fields: Record<string, string> = {};
  let fileHandle: FileHandle | null = null;
  let fileSize = 0;
  let stored = false;
  let closed = false;
  try {
    // Skip the preamble up to the first boundary.
    if (!(await stream.consumeUntil(delimiter, () => undefined))) {
      throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
    }
    for (;;) {
      if (!(await stream.ensure(2))) {
        throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
      }
      const marker = stream.take(2);
      if (marker.equals(Buffer.from("--"))) {
        stored = true;
        break;
      }
      if (!marker.equals(Buffer.from("\r\n"))) {
        throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
      }
      const headerBlock = await stream.readUntil(headerTerminator, MAX_HEADER_BYTES);
      if (!headerBlock) {
        throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
      }
      const headers = headerBlock.toString("utf8");
      const dispositionLine = headers
        .split("\r\n")
        .find((line) => /^content-disposition:/i.test(line));
      if (!dispositionLine) {
        throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
      }
      const disposition = dispositionLine.slice(dispositionLine.indexOf(":") + 1);
      const name = dispositionValue(disposition, "name");
      const filename = dispositionValue(disposition, "filename");
      if (name === fileField && filename !== null) {
        if (fileHandle || fileSize > 0 || stored) {
          throw new V3BackupError("Send a single backup file", "bad_request", 400);
        }
        fileHandle = await open(filePath, "w", 0o600);
        const handle = fileHandle;
        const found = await stream.consumeUntil(delimiter, async (chunk) => {
          await handle.write(chunk);
          fileSize += chunk.length;
        });
        if (!found) throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
        await handle.close();
        fileHandle = null;
      } else {
        const chunks: Buffer[] = [];
        let size = 0;
        const found = await stream.consumeUntil(delimiter, (chunk) => {
          size += chunk.length;
          if (size > MAX_FIELD_BYTES)
            throw new V3BackupError("Form field is too large", "bad_request", 400);
          chunks.push(chunk);
        });
        if (!found) throw new V3BackupError("Malformed multipart upload", "bad_request", 400);
        if (name) fields[name] = Buffer.concat(chunks).toString("utf8");
      }
    }
  } catch (error) {
    if (fileHandle) await fileHandle.close().catch(() => undefined);
    await rm(filePath, { force: true }).catch(() => undefined);
    await stream.cancel();
    closed = true;
    throw error;
  } finally {
    if (!closed) stream.release();
  }
  if (!stored || fileSize === 0) {
    await rm(filePath, { force: true }).catch(() => undefined);
    throw new V3BackupError("Choose a backup file to restore", "backup_file_required", 400);
  }
  return { filePath, fileSize, fields };
}
