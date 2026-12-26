import {
  EMPTY_HOUSEHOLD,
  parseHousehold,
  serializeHousehold,
  type Household,
} from "@penny/core/household";
import { getBaseCurrency } from "./currencies";
import { withWorkspace, type SqlClient } from "../client";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const OLLAMA_URL_ERROR =
  "The Ollama address must point to this computer (localhost). To use Ollama on another machine, set PENNY_ALLOW_REMOTE_OLLAMA=1.";

export type CategorizationMode = "hybrid" | "review" | "auto";

export interface AppSettingsRecord {
  monthsToSync: number;
  aiProvider: string;
  ollamaUrl: string;
  ollamaModel: string;
  showBrowser: boolean;
  paydayDay: number;
  monthlyTarget: number | null;
  autoSyncEnabled: boolean;
  autoSyncTime: string;
  autoSyncTime2: string;
  billReminderDays: number;
  notifyQuietEnabled: boolean;
  notifyQuietStart: string;
  notifyQuietEnd: string;
  notifyTelegram: boolean;
  notifyDigest: boolean;
  notifyDesktop: boolean;
  benefitPersonalization: boolean;
  categorizationMode: CategorizationMode;
  language: "en" | "he" | "ru" | "fr";
  mcpWrite: boolean;
  baseCurrency: string;
  displayName: string;
  household: Household;
  recommendedSetupVersion: number;
}

export class SettingsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsError";
  }
}

const validTime = (value: string | undefined, fallback: string) =>
  value && TIME_RE.test(value) ? value : fallback;

const parseCategorizationMode = (value: unknown): CategorizationMode =>
  value === "review" || value === "auto" || value === "hybrid" ? value : "hybrid";

const recommendedSetupVersion = (value: unknown): number => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

function normalizeOllamaUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const allowRemote = process.env.PENNY_ALLOW_REMOTE_OLLAMA === "1";
  if (!allowRemote && !LOOPBACK.has(url.hostname)) return null;
  return url.origin;
}

async function readMap(
  tx: SqlClient,
  table: "settings" | "workspace_settings",
  workspaceId?: string,
): Promise<Map<string, string>> {
  const rows =
    table === "settings"
      ? await tx.all<{ key: string; value: string }>("SELECT key, value FROM settings")
      : await tx.all<{ key: string; value: string }>(
          "SELECT key, value FROM workspace_settings WHERE workspace_id = $1",
          [workspaceId ?? ""],
        );
  return new Map(rows.map((row) => [row.key, row.value]));
}

function householdOf(raw: string | undefined): Household {
  if (!raw) return EMPTY_HOUSEHOLD;
  try {
    return parseHousehold(JSON.parse(raw));
  } catch {
    return EMPTY_HOUSEHOLD;
  }
}

/** The active profile's name is the display name; the seeded "Default" profile has none. */
async function displayNameOf(
  tx: SqlClient,
  workspaceId: string,
  global: Map<string, string>,
  profileName?: string,
): Promise<string> {
  if (profileName && profileName !== "Default") return profileName;
  const ws = await tx.get<{ name: string }>("SELECT name FROM workspaces WHERE id = $1", [
    workspaceId,
  ]);
  if (ws && ws.name !== "Default") return ws.name;
  return global.get("display_name")?.trim() ?? "";
}

export async function getProfileName(
  client: SqlClient,
  workspaceId: string,
  profileId: number,
): Promise<{ id: number; name: string } | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string; name: string }>(
      "SELECT id::text AS id, name FROM profiles WHERE workspace_id = $1 AND id = $2",
      [workspaceId, profileId],
    );
    return row ? { id: Number(row.id), name: row.name } : null;
  });
}

export async function getAppSettings(
  client: SqlClient,
  workspaceId: string,
  profileName?: string,
): Promise<AppSettingsRecord> {
  const baseCurrency = await getBaseCurrency(client);
  return withWorkspace(client, workspaceId, async (tx) => {
    const global = await readMap(tx, "settings");
    const local = await readMap(tx, "workspace_settings", workspaceId);
    const targetRaw = local.get("monthly_target");
    const target = targetRaw != null ? Number(targetRaw) : Number.NaN;
    return {
      monthsToSync: Number(local.get("months_to_sync") ?? "3"),
      aiProvider: global.get("ai_provider") ?? "none",
      ollamaUrl: global.get("ai_ollama_url") ?? "http://localhost:11434",
      ollamaModel: global.get("ai_ollama_model") ?? "llama3.2:3b",
      showBrowser: local.get("scraper_show_browser") === "true",
      paydayDay: Number(local.get("payday_day") ?? "1"),
      monthlyTarget: Number.isFinite(target) && target > 0 ? target : null,
      autoSyncEnabled: global.get("auto_sync_enabled") !== "false",
      autoSyncTime: validTime(global.get("auto_sync_time"), "06:00"),
      autoSyncTime2: validTime(global.get("auto_sync_time_2"), ""),
      billReminderDays: (() => {
        const n = Number(local.get("bill_reminder_days") ?? "2");
        return Number.isInteger(n) && n >= 0 && n <= 14 ? n : 2;
      })(),
      notifyQuietEnabled: local.get("notify_quiet_enabled") === "true",
      notifyQuietStart: validTime(local.get("notify_quiet_start"), "22:00"),
      notifyQuietEnd: validTime(local.get("notify_quiet_end"), "07:00"),
      notifyTelegram: local.get("notify_telegram") !== "false",
      notifyDigest: local.get("notify_digest") !== "false",
      notifyDesktop: local.get("notify_desktop") !== "false",
      benefitPersonalization: local.get("benefit_personalization") !== "false",
      categorizationMode: parseCategorizationMode(local.get("categorization_mode")),
      language:
        global.get("language") === "en"
          ? "en"
          : global.get("language") === "ru"
            ? "ru"
            : global.get("language") === "fr"
              ? "fr"
              : "he",
      mcpWrite: global.get("mcp_write") === "true",
      baseCurrency,
      displayName: await displayNameOf(tx, workspaceId, global, profileName),
      household: householdOf(local.get("household")),
      recommendedSetupVersion: recommendedSetupVersion(local.get("recommended_setup_version")),
    };
  });
}

async function globalSetting(tx: SqlClient, key: string, value: string): Promise<void> {
  await tx.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`,
    [key, value],
  );
}

async function localSetting(
  tx: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (workspace_id, key) DO UPDATE
       SET value = excluded.value, updated_at = now()`,
    [workspaceId, key, value],
  );
}

/** Reads one workspace setting, or null when it has never been written. */
export async function getWorkspaceSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    return row?.value ?? null;
  });
}

/** Upserts one workspace setting without touching the rest of the settings map. */
export async function setWorkspaceSetting(
  client: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await localSetting(tx, workspaceId, key, value);
  });
}

export interface SettingsPatch {
  [key: string]: unknown;
}

/** Validates and applies a partial settings body, mirroring the v2.2 field rules. */
export async function updateAppSettings(
  client: SqlClient,
  workspaceId: string,
  body: SettingsPatch,
  profile?: { id: number; name: string } | null,
): Promise<AppSettingsRecord> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const settings = body as Record<string, unknown>;
    if (settings.monthsToSync !== undefined) {
      const months = settings.monthsToSync;
      if (typeof months !== "number" || !Number.isInteger(months) || months < 1 || months > 36)
        throw new SettingsError("monthsToSync must be 1-36 months");
      await localSetting(tx, workspaceId, "months_to_sync", String(months));
    }
    if (settings.baseCurrency !== undefined) {
      const code = String(settings.baseCurrency).trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code))
        throw new SettingsError("baseCurrency must be a three-letter code");
      await globalSetting(tx, "base_currency", code);
    }
    if (typeof settings.aiProvider === "string")
      await globalSetting(tx, "ai_provider", settings.aiProvider);
    if (settings.ollamaUrl !== undefined) {
      const url = normalizeOllamaUrl(String(settings.ollamaUrl));
      if (!url) throw new SettingsError(OLLAMA_URL_ERROR);
      await globalSetting(tx, "ai_ollama_url", url);
    }
    if (typeof settings.ollamaModel === "string")
      await globalSetting(tx, "ai_ollama_model", settings.ollamaModel);
    if (typeof settings.showBrowser === "boolean")
      await localSetting(tx, workspaceId, "scraper_show_browser", String(settings.showBrowser));
    if (settings.billReminderDays !== undefined) {
      const days = settings.billReminderDays;
      if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > 14)
        throw new SettingsError("billReminderDays must be 0-14");
      await localSetting(tx, workspaceId, "bill_reminder_days", String(days));
    }
    if (typeof settings.notifyQuietEnabled === "boolean")
      await localSetting(
        tx,
        workspaceId,
        "notify_quiet_enabled",
        String(settings.notifyQuietEnabled),
      );
    if (typeof settings.notifyQuietStart === "string") {
      if (!TIME_RE.test(settings.notifyQuietStart))
        throw new SettingsError("notifyQuietStart must be HH:MM 24-hour");
      await localSetting(tx, workspaceId, "notify_quiet_start", settings.notifyQuietStart);
    }
    if (typeof settings.notifyQuietEnd === "string") {
      if (!TIME_RE.test(settings.notifyQuietEnd))
        throw new SettingsError("notifyQuietEnd must be HH:MM 24-hour");
      await localSetting(tx, workspaceId, "notify_quiet_end", settings.notifyQuietEnd);
    }
    for (const [key, value] of [
      ["notify_telegram", settings.notifyTelegram],
      ["notify_digest", settings.notifyDigest],
      ["notify_desktop", settings.notifyDesktop],
      ["benefit_personalization", settings.benefitPersonalization],
    ] as const) {
      if (typeof value === "boolean") await localSetting(tx, workspaceId, key, String(value));
    }
    if (typeof settings.categorizationMode === "string") {
      if (!["hybrid", "review", "auto"].includes(settings.categorizationMode))
        throw new SettingsError("categorizationMode must be hybrid, review or auto");
      await localSetting(tx, workspaceId, "categorization_mode", settings.categorizationMode);
    }
    if (settings.paydayDay !== undefined) {
      if (typeof settings.paydayDay !== "number" || !Number.isFinite(settings.paydayDay))
        throw new SettingsError("paydayDay must be a number 1-28");
      const clamped = Math.max(1, Math.min(28, Math.round(settings.paydayDay)));
      await localSetting(tx, workspaceId, "payday_day", String(clamped));
    }
    if (settings.monthlyTarget !== undefined) {
      const target = settings.monthlyTarget;
      if (target != null && (typeof target !== "number" || !Number.isFinite(target)))
        throw new SettingsError("monthlyTarget must be a positive number or null");
      if (target == null || (target as number) <= 0)
        await tx.query(
          "DELETE FROM workspace_settings WHERE workspace_id = $1 AND key = 'monthly_target'",
          [workspaceId],
        );
      else
        await localSetting(tx, workspaceId, "monthly_target", String(Math.round(target as number)));
    }
    if (typeof settings.autoSyncEnabled === "boolean")
      await globalSetting(tx, "auto_sync_enabled", String(settings.autoSyncEnabled));
    if (typeof settings.autoSyncTime === "string") {
      if (!TIME_RE.test(settings.autoSyncTime))
        throw new SettingsError("autoSyncTime must be HH:MM 24-hour");
      await globalSetting(tx, "auto_sync_time", settings.autoSyncTime);
    }
    if (typeof settings.autoSyncTime2 === "string") {
      if (settings.autoSyncTime2 !== "" && !TIME_RE.test(settings.autoSyncTime2))
        throw new SettingsError("autoSyncTime2 must be HH:MM 24-hour or empty");
      await globalSetting(tx, "auto_sync_time_2", settings.autoSyncTime2);
    }
    if (typeof settings.language === "string") {
      if (
        settings.language !== "en" &&
        settings.language !== "he" &&
        settings.language !== "ru" &&
        settings.language !== "fr"
      )
        throw new SettingsError("language must be 'en', 'he', 'ru' or 'fr'");
      await globalSetting(tx, "language", settings.language);
    }
    if (typeof settings.displayName === "string") {
      const name = settings.displayName.trim().slice(0, 40);
      if (name && profile)
        await tx.query("UPDATE profiles SET name = $2 WHERE id = $1 AND workspace_id = $3", [
          profile.id,
          name,
          workspaceId,
        ]);
      else if (name)
        await tx.query("UPDATE workspaces SET name = $2 WHERE id = $1", [workspaceId, name]);
    }
    if (settings.household !== undefined)
      await localSetting(
        tx,
        workspaceId,
        "household",
        serializeHousehold(settings.household as Household),
      );
    if (settings.recommendedSetupVersion !== undefined) {
      const version = settings.recommendedSetupVersion;
      if (typeof version !== "number" || !Number.isInteger(version) || version < 0)
        throw new SettingsError("recommendedSetupVersion must be a non-negative integer");
      await localSetting(tx, workspaceId, "recommended_setup_version", String(version));
    }
    if (typeof settings.mcpWrite === "boolean")
      await globalSetting(tx, "mcp_write", String(settings.mcpWrite));

    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'settings.update', 'settings', 'workspace', NULL, $2)`,
      [workspaceId, JSON.stringify({ keys: Object.keys(settings) })],
    );
  });
  return getAppSettings(client, workspaceId, profile?.name);
}

export interface AiProviderConfig {
  provider: string;
  ollamaUrl?: string;
  ollamaModel?: string;
  /** Setting keys already encrypted by the server (hex values written to the global settings table). */
  secrets?: Record<string, string>;
  /** Non-secret provider options stored as global setting keys (for example ai_base_url, ai_model). */
  options?: Record<string, string>;
}

/** Stores the AI provider, local Ollama options and optional encrypted key material with one workspace audit row. */
export async function saveAiProviderConfig(
  client: SqlClient,
  workspaceId: string,
  config: AiProviderConfig,
): Promise<AppSettingsRecord> {
  const allowed = [
    "claude",
    "openai",
    "ollama",
    "openai_compatible",
    "gemini_api",
    "bedrock",
    "vertex",
    "codex",
    "gemini",
    "opencode",
    "kilo",
    "none",
  ];
  if (!allowed.includes(config.provider)) throw new SettingsError("invalid provider");
  const secretEntries = Object.entries(config.secrets ?? {});
  if (secretEntries.some(([key]) => !/^ai_[a-z0-9_]+$/.test(key)))
    throw new SettingsError("invalid secret key");
  const optionEntries = Object.entries(config.options ?? {});
  if (
    optionEntries.some(
      ([key, value]) => !/^ai_[a-z0-9_]+$/.test(key) || value.length > 2000 || !value.trim(),
    )
  )
    throw new SettingsError("invalid option");
  await withWorkspace(client, workspaceId, async (tx) => {
    if (config.ollamaUrl !== undefined) {
      const url = normalizeOllamaUrl(config.ollamaUrl);
      if (!url) throw new SettingsError(OLLAMA_URL_ERROR);
      await globalSetting(tx, "ai_ollama_url", url);
    }
    if (config.ollamaModel !== undefined) {
      if (!config.ollamaModel.trim()) throw new SettingsError("ollamaModel must not be empty");
      await globalSetting(tx, "ai_ollama_model", config.ollamaModel);
    }
    await globalSetting(tx, "ai_provider", config.provider);
    for (const [key, value] of secretEntries) await globalSetting(tx, key, value);
    for (const [key, value] of optionEntries) await globalSetting(tx, key, value);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'settings.ai.provider', 'settings', 'ai_provider', NULL, $2)`,
      [
        workspaceId,
        JSON.stringify({
          provider: config.provider,
          secretKeys: Object.keys(config.secrets ?? {}),
          optionKeys: Object.keys(config.options ?? {}),
        }),
      ],
    );
  });
  return getAppSettings(client, workspaceId);
}
