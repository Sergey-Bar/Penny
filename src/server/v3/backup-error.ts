/** Error envelope shared by backup/restore helpers without pulling pg_dump into cloud bundles. */
export class V3BackupError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "V3BackupError";
  }
}
