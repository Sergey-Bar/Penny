import "server-only";

import { getGlobalSetting, setGlobalSetting } from "@/server/db/queries/settings";
import {
  MCP_WRITE_TOOLS,
  isMcpWriteTool,
  validateMcpWrite,
  mcpWriteConsentText,
  type McpWriteTool,
} from "./mcp-write-contract";

export { isMcpWriteTool, validateMcpWrite, mcpWriteConsentText, type McpWriteTool };

/**
 * MCP write access is a deliberate opt-in, off unless a person turned it on in Settings.
 * The flag is independent from the read token: the read token alone never gains write scope.
 */
const MCP_WRITE_SETTING = "mcp_write";

export function mcpWriteEnabled(): boolean {
  return getGlobalSetting(MCP_WRITE_SETTING) === "true";
}

export function setMcpWriteEnabled(enabled: boolean): void {
  setGlobalSetting(MCP_WRITE_SETTING, enabled ? "true" : "false");
}

/** The write tools the MCP server advertises: none while the flag is off. */
export function mcpWriteTools(): readonly McpWriteTool[] {
  return mcpWriteEnabled() ? MCP_WRITE_TOOLS : [];
}
