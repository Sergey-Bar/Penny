export type RuntimeProfile = "desktop" | "server" | "cloud";

export interface ProfileCapabilities {
  profile: RuntimeProfile;
  bankScraping: boolean;
  bots: boolean;
  localAi: boolean;
  embeddedPostgres: boolean;
  pgDumpBackup: boolean;
  remoteTunnels: boolean;
  desktopUpdater: boolean;
  remoteMcpOAuth: boolean;
  filesystemStorage: boolean;
  postgresStorage: boolean;
  localWorker: boolean;
  cronWorker: boolean;
  authAlwaysRequired: boolean;
}

const CAPABILITIES: Record<RuntimeProfile, ProfileCapabilities> = {
  desktop: {
    profile: "desktop",
    bankScraping: true,
    bots: true,
    localAi: true,
    embeddedPostgres: true,
    pgDumpBackup: true,
    remoteTunnels: true,
    desktopUpdater: true,
    remoteMcpOAuth: true,
    filesystemStorage: true,
    postgresStorage: true,
    localWorker: true,
    cronWorker: false,
    authAlwaysRequired: false,
  },
  server: {
    profile: "server",
    bankScraping: true,
    bots: true,
    localAi: true,
    embeddedPostgres: false,
    pgDumpBackup: true,
    remoteTunnels: true,
    desktopUpdater: false,
    remoteMcpOAuth: true,
    filesystemStorage: true,
    postgresStorage: true,
    localWorker: true,
    cronWorker: false,
    authAlwaysRequired: false,
  },
  cloud: {
    profile: "cloud",
    bankScraping: false,
    bots: false,
    localAi: false,
    embeddedPostgres: false,
    pgDumpBackup: false,
    remoteTunnels: false,
    desktopUpdater: false,
    remoteMcpOAuth: false,
    filesystemStorage: false,
    postgresStorage: true,
    localWorker: false,
    cronWorker: true,
    authAlwaysRequired: true,
  },
};

export function isRuntimeProfile(value: unknown): value is RuntimeProfile {
  return value === "desktop" || value === "server" || value === "cloud";
}

export function profileCapabilities(profile: RuntimeProfile): ProfileCapabilities {
  return CAPABILITIES[profile];
}

export type CloudUnsupportedFeature =
  | "bank_scraping"
  | "bots"
  | "local_ai"
  | "embedded_postgres"
  | "pg_dump_backup"
  | "remote_tunnels"
  | "desktop_updater"
  | "remote_mcp_oauth"
  | "filesystem_storage";

export interface CloudUnsupportedInfo {
  code: string;
  en: string;
  he: string;
}

export const CLOUD_UNSUPPORTED: Record<CloudUnsupportedFeature, CloudUnsupportedInfo> = {
  bank_scraping: {
    code: "cloud_unsupported_bank_scraping",
    en: "Automatic bank and pension sync runs only in desktop/server. Import a statement file here instead.",
    he: "סנכרון אוטומטי של בנקים ופנסיה זמין רק ב-desktop/server. ייבאו כאן קובץ תנועות במקום.",
  },
  bots: {
    code: "cloud_unsupported_bots",
    en: "Telegram and email bots run only in desktop/server. Use the app or the companion API in cloud.",
    he: "בוטים של טלגרם ודוא״ל זמינים רק ב-desktop/server. השתמשו באפליקציה או ב-API של המכשיר בענן.",
  },
  local_ai: {
    code: "cloud_unsupported_local_ai",
    en: "Local Ollama/CLI AI runs only in desktop/server. Add a hosted AI provider key in cloud.",
    he: "מודלי AI מקומיים (Ollama/CLI) זמינים רק ב-desktop/server. הגדירו ספק AI מאוחסן בענן.",
  },
  embedded_postgres: {
    code: "cloud_unsupported_embedded_postgres",
    en: "Embedded PostgreSQL is not available in cloud; cloud uses a managed PostgreSQL database.",
    he: "PostgreSQL מוטמע אינו זמין בענן; בענן משתמשים ב-PostgreSQL מנוהל.",
  },
  pg_dump_backup: {
    code: "cloud_unsupported_pg_dump",
    en: "pg_dump backup and restore run only in desktop/server. In cloud use Neon branch/history restore and Settings > Data JSON export.",
    he: "גיבוי ושחזור pg_dump זמינים רק ב-desktop/server. בענן השתמשו בשחזור היסטוריית/ענף Neon ובייצוא JSON בהגדרות > נתונים.",
  },
  remote_tunnels: {
    code: "cloud_unsupported_remote_tunnels",
    en: "LAN, Tailscale and Cloudflare tunnel settings apply to desktop/server only; cloud already serves HTTPS.",
    he: "הגדרות LAN, Tailscale ו-Cloudflare tunnel חלות רק על desktop/server; בענן האפליקציה ממילא מוגשת ב-HTTPS.",
  },
  desktop_updater: {
    code: "cloud_unsupported_desktop_updater",
    en: "The desktop updater applies only to the desktop app; cloud updates deploy with Vercel.",
    he: "מערכת העדכונים שייכת לאפליקציית הדסקטופ בלבד; עדכוני ענן נפרסים דרך Vercel.",
  },
  remote_mcp_oauth: {
    code: "cloud_unsupported_remote_mcp_oauth",
    en: "Remote MCP OAuth runs only in desktop/server; cloud exposes the read-only companion API instead.",
    he: "OAuth ל-MCP מרוחק זמין רק ב-desktop/server; בענן זמין ה-API לקריאה בלבד של המכשיר.",
  },
  filesystem_storage: {
    code: "cloud_unsupported_filesystem",
    en: "Cloud stores files in PostgreSQL only and never writes uploads to the server filesystem.",
    he: "בענן קבצים נשמרים ב-PostgreSQL בלבד ואין כתיבה של העלאות לדיסק של השרת.",
  },
};

export interface ProfileConfigErrorShape {
  code: string;
  message: string;
}

export class ProfileConfigError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ProfileConfigError";
    this.code = code;
  }
}

export type EnvLike = Record<string, string | undefined>;

export function resolveProfileName(env: EnvLike = process.env): RuntimeProfile {
  const raw = env.PENNY_PROFILE?.trim().toLowerCase();
  if (!raw) return "server";
  if (isRuntimeProfile(raw)) return raw;
  throw new ProfileConfigError(
    "invalid_profile",
    `PENNY_PROFILE must be desktop, server or cloud (received "${raw}")`,
  );
}

function parsePostgresUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return null;
    return url;
  } catch {
    return null;
  }
}

function hasVerifyFullTls(url: URL, env: EnvLike): boolean {
  const ssl = url.searchParams.get("sslmode")?.toLowerCase();
  const flag = env.PENNY_DATABASE_SSL?.trim().toLowerCase();
  return ssl === "verify-full" || flag === "verify-full";
}

/** Cloud configuration problems with stable codes; empty means the environment is valid. */
export function cloudConfigIssues(env: EnvLike = process.env): ProfileConfigErrorShape[] {
  const issues: ProfileConfigErrorShape[] = [];
  const add = (code: string, message: string) => issues.push({ code, message });
  if (env.VERCEL_ENV?.trim().toLowerCase() === "preview") {
    add(
      "cloud_preview_forbidden",
      "Preview deployments are disabled for cloud; deploy only the production branch",
    );
  }
  if (env.PENNY_DATABASE_URL?.trim()) {
    add(
      "cloud_owner_url_present",
      "PENNY_DATABASE_URL (owner credentials) must never be set in the cloud web runtime",
    );
  }
  if (env.PENNY_STORAGE?.trim().toLowerCase() === "local") {
    add(
      "cloud_local_storage_forbidden",
      "Cloud uses PostgreSQL storage; PENNY_STORAGE=local is refused",
    );
  }
  const appUrlRaw = env.PENNY_DATABASE_APP_URL?.trim();
  if (!appUrlRaw) {
    add(
      "cloud_database_app_url_missing",
      "PENNY_DATABASE_APP_URL (pooled penny_app URL) is required",
    );
  } else {
    const appUrl = parsePostgresUrl(appUrlRaw);
    if (!appUrl)
      add("cloud_database_url_invalid", "PENNY_DATABASE_APP_URL is not a PostgreSQL URL");
    else {
      if (!hasVerifyFullTls(appUrl, env))
        add(
          "cloud_database_tls_required",
          "Cloud requires TLS verify-full (sslmode=verify-full or PENNY_DATABASE_SSL=verify-full)",
        );
      if ((appUrl.username || "").toLowerCase() !== "penny_app")
        add("cloud_database_role_required", "PENNY_DATABASE_APP_URL must connect as penny_app");
    }
  }
  if (!env.PENNY_DATA_KEY?.trim() && !env.PENNY_V3_DATA_KEY?.trim())
    add("cloud_data_key_missing", "PENNY_DATA_KEY (or PENNY_V3_DATA_KEY) is required");
  if (!env.PENNY_CRON_SECRET?.trim())
    add(
      "cloud_cron_secret_missing",
      "PENNY_CRON_SECRET is required for the protected cron endpoint",
    );
  return issues;
}

export function assertCloudConfig(env: EnvLike = process.env): void {
  const issues = cloudConfigIssues(env);
  if (issues.length) {
    const first = issues[0];
    throw new ProfileConfigError(
      first.code,
      issues.map((issue) => `${issue.code}: ${issue.message}`).join("; "),
    );
  }
}
