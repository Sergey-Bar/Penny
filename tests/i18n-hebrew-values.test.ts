import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const he = JSON.parse(
  readFileSync(join(process.cwd(), "src/i18n/messages/he.json"), "utf8"),
) as Record<string, unknown>;

/** Common English UI words that must not appear in a Hebrew value. */
const ENGLISH_UI = new Set([
  "add",
  "account",
  "amount",
  "back",
  "budget",
  "cancel",
  "choose",
  "close",
  "code",
  "confirm",
  "delete",
  "documents",
  "done",
  "download",
  "edit",
  "expense",
  "failed",
  "file",
  "full",
  "imported",
  "income",
  "inbox",
  "new",
  "next",
  "no",
  "open",
  "partner",
  "pull",
  "read",
  "remove",
  "report",
  "save",
  "search",
  "settings",
  "short",
  "start",
  "tokens",
  "tools",
  "transactions",
  "update",
  "workspace",
  "yes",
  "you",
]);

/**
 * Technical copy that names a provider's own UI or a shell command. The Hebrew sentence around
 * it is translated; only the path the user must click is not.
 */
const ALLOWED_KEYS = new Set([
  "banks.fields.apiToken.hint",
  "banks.fields.email.placeholder",
  "categoryDescriptions.Internet & TV",
  "fileImport.folder.description",
  "legacy.auto.badPath",
  "remoteAccess.usersHint",
  "settings.aggregators.title",
  "settings.ai.providerKiloTitle",
  "settings.bankDetail.wiseImportHint",
  "settings.data.exportWorkspace",
  "settings.financy.title",
  "settings.privacy.lanRestartManual",
  "settings.privacy.quickAddAndroidSteps",
  "settings.privacy.quickAddIphoneSteps",
  "setup.completeStorageValue",
  "sheetImport.keyboardHint",
  "telegram.linkedHint",
  "telegram.step2Hint",
  "telegram.waiting",
  "update.how_docker",
  "update.how_source",
]);

/** Removes ICU placeholders, including nested plural/select bodies. */
function withoutIcu(value: string): string {
  let out = "";
  let depth = 0;
  for (const char of value) {
    if (char === "{") depth += 1;
    else if (char === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += char;
  }
  return out;
}

function latinWords(value: string): string[] {
  return (withoutIcu(value).match(/[A-Za-z]+/g) ?? []).map((word) => word.toLowerCase());
}

describe("Hebrew message values", () => {
  it("has no untranslated English UI words outside technical allowlisted keys", () => {
    const violations: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string") {
        if (ALLOWED_KEYS.has(path)) return;
        for (const word of latinWords(value)) {
          if (ENGLISH_UI.has(word)) violations.push(`${path}: ${word}`);
        }
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          walk(child, path ? `${path}.${key}` : key);
        }
      }
    };
    walk(he, "");
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("would catch an untranslated heading", () => {
    expect(latinWords("Inbox")).toEqual(["inbox"]);
    expect(withoutIcu("{count, plural, one {מסמך} other {מסמכים}}")).toBe("");
  });
});
