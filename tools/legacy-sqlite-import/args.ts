export interface LegacyImportOptions {
  source: string;
  target: string;
  mode: "dry-run" | "live";
  yes: boolean;
  verifyOnly: boolean;
  rollback: boolean;
  stateDir: string;
  backupDir: string;
  key?: string;
}

export interface ParsedLegacyImport {
  help: boolean;
  errors: string[];
  options?: LegacyImportOptions;
}

export const LEGACY_IMPORT_USAGE = `Penny legacy SQLite import (one-time tool, never loaded by the app)

Usage:
  npm run legacy:import -- --source <penny.db> --target <postgres-url> [options]

Options:
  --dry-run        Run preflight, backup and copy rehearsal without cutover (default)
  --live           Commit the imported data after verification
  --yes            Required with --live; confirms the target database is the intended one
  --verify-only    Run the verification pass for an existing state journal
  --rollback       Roll back a live import that still has rollback available
  --state-dir <d>  Where the upgrade journal is kept (default .penny-upgrade)
  --backup-dir <d> Where the encrypted source backup is written (default backups/upgrade)

Safety:
  - The SQLite key is read from PENNY_SQLITE_KEY, never from argv.
  - Secrets are never printed; only row counts, checksums and phases are shown.
  - The app never opens SQLite; this tool is the only SQLite reader and can be deleted after the
    migration window.
`;

export function parseLegacyImportArgs(argv: string[]): ParsedLegacyImport {
  const errors: string[] = [];
  const options: Partial<LegacyImportOptions> = {
    mode: "dry-run",
    yes: false,
    verifyOnly: false,
    rollback: false,
  };
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        errors.push(`${arg} needs a value`);
        return "";
      }
      index += 1;
      return value;
    };
    switch (arg) {
      case "--help":
      case "-h":
        help = true;
        break;
      case "--source":
        options.source = next();
        break;
      case "--target":
        options.target = next();
        break;
      case "--dry-run":
        options.mode = "dry-run";
        break;
      case "--live":
        options.mode = "live";
        break;
      case "--yes":
        options.yes = true;
        break;
      case "--verify-only":
        options.verifyOnly = true;
        break;
      case "--rollback":
        options.rollback = true;
        break;
      case "--state-dir":
        options.stateDir = next();
        break;
      case "--backup-dir":
        options.backupDir = next();
        break;
      case "--key":
        errors.push("never pass the SQLite key in argv; use PENNY_SQLITE_KEY");
        if (argv[index + 1] !== undefined) index += 1;
        break;
      default:
        errors.push(`unknown argument: ${arg}`);
    }
  }
  if (help) return { help: true, errors };
  if (!options.rollback) {
    if (!options.source) errors.push("--source is required");
    if (!options.target) errors.push("--target is required");
  }
  if (options.mode === "live" && !options.yes) errors.push("--live requires --yes");
  const target = options.target ?? "";
  if (target && !/^postgres(?:ql)?:\/\//i.test(target)) {
    errors.push("--target must be a PostgreSQL connection URL");
  }
  if (options.verifyOnly && options.mode === "live")
    errors.push("--verify-only cannot be combined with --live");
  options.stateDir = options.stateDir ?? ".penny-upgrade";
  options.backupDir = options.backupDir ?? "backups/upgrade";
  if (errors.length > 0) return { help: false, errors };
  return { help: false, errors, options: options as LegacyImportOptions };
}
