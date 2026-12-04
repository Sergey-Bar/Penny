/**
 * The one place that names the models Penny talks to. Bump a value here, not in the callers, so
 * the status endpoint, the ask path, the providers and Pip never disagree about which model runs.
 */
export const AI_MODELS = {
  claude: "claude-haiku-4-5-20251001",
  openai: "gpt-4o-mini",
} as const;
