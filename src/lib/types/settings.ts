import type { Household } from "../household";
import type { CategorizationMode } from "../import/categorize-policy";

export interface AppSettings {
  monthsToSync: number;
  aiProvider:
    | "claude"
    | "openai"
    | "ollama"
    | "openai_compatible"
    | "gemini_api"
    | "bedrock"
    | "vertex"
    | "codex"
    | "gemini"
    | "opencode"
    | "kilo"
    | "none";
  ollamaUrl: string;
  ollamaModel: string;
  showBrowser: boolean;
  paydayDay: number;
  monthlyTarget: number | null;
  autoSyncEnabled: boolean;
  autoSyncTime: string;
  /** Optional second daily sync, HH:MM Israel time; empty when only one run is wanted. */
  autoSyncTime2: string;
  /** Days before an expected bill to remind about it; 0 = off. */
  billReminderDays: number;
  notifyQuietEnabled: boolean;
  notifyQuietStart: string;
  notifyQuietEnd: string;
  /** Telegram is the delivery channel for the scheduled digest. */
  notifyTelegram: boolean;
  /** Daily/weekly digest on or off. */
  notifyDigest: boolean;
  /** Browser/desktop alerts in the bell. */
  notifyDesktop: boolean;
  /** Local-only benefit matching in the Benefits tab; the general catalog stays available when off. */
  benefitPersonalization: boolean;
  /** How Penny applies inferred categories: hybrid writes certain sources, review queues them all. */
  categorizationMode: CategorizationMode;
  language: "en" | "he" | "ru" | "fr";
  /** Global opt-in for the MCP draft tools; off by default. */
  mcpWrite: boolean;
  /** ISO code the dashboard and reports display; amounts stay normalized to ILS. */
  baseCurrency: string;
  displayName: string;
  household: Household;
  /** The recommended-setup version this workspace has applied or dismissed; lower = show the one-time card. */
  recommendedSetupVersion: number;
}

export interface OllamaModelInfo {
  name: string;
  sizeGb: number;
  description: string;
  recommended?: boolean;
}

export const RECOMMENDED_OLLAMA_MODELS: OllamaModelInfo[] = [
  {
    name: "llama3.2:3b",
    sizeGb: 2.0,
    description: "Recommended. Fast and accurate enough for categorizing.",
    recommended: true,
  },
  {
    name: "llama3.2:1b",
    sizeGb: 1.3,
    description: "Smallest and fastest. Slightly less accurate.",
  },
  {
    name: "llama3.1:8b",
    sizeGb: 4.7,
    description: "Higher quality, slower, larger download.",
  },
  {
    name: "qwen2.5:3b",
    sizeGb: 1.9,
    description: "Alternative 3B model from Alibaba.",
  },
];
