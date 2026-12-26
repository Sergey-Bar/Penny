import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  mobileCiViolations,
  playwrightConfigViolations,
  playwrightVersionViolations,
} from "../scripts/qa/lib/ci-contract.mjs";

describe("CI contract", () => {
  it("flags a Playwright config no workflow calls", () => {
    const failures = playwrightConfigViolations({
      configFiles: ["playwright.config.ts", "playwright.v3.config.ts"],
      scripts: {
        e2e: "playwright test",
        "e2e:v3": "playwright test --config playwright.v3.config.ts",
      },
      workflowText: "run: npm run e2e\n",
    });
    expect(failures).toEqual([
      expect.stringContaining("playwright.v3.config.ts is not referenced by any workflow"),
    ]);
    expect(
      playwrightConfigViolations({
        configFiles: ["playwright.config.ts", "playwright.v3.config.ts"],
        scripts: {
          e2e: "playwright test",
          "e2e:v3": "playwright test --config playwright.v3.config.ts",
        },
        workflowText: "run: npm run e2e\nrun: npm run e2e:v3\n",
      }),
    ).toEqual([]);
  });

  it("flags Playwright package or override version skew", () => {
    const pkg = {
      devDependencies: { "@playwright/test": "1.65.1" },
      overrides: { "playwright-core": "1.64.1" },
    };
    const lock = {
      packages: {
        "node_modules/@playwright/test": { version: "1.65.1" },
        "node_modules/playwright": { version: "1.65.1" },
        "node_modules/playwright-core": { version: "1.64.1" },
      },
    };
    const failures = playwrightVersionViolations({ pkg, lock });
    expect(failures).toEqual([
      expect.stringContaining("playwright-core 1.64.1 != @playwright/test 1.65.1"),
      expect.stringContaining("package.json overrides playwright-core to 1.64.1"),
    ]);
    expect(
      playwrightVersionViolations({
        pkg: { devDependencies: { "@playwright/test": "1.65.1" } },
        lock: {
          packages: {
            "node_modules/@playwright/test": { version: "1.65.1" },
            "node_modules/playwright": { version: "1.65.1" },
            "node_modules/playwright-core": { version: "1.65.1" },
          },
        },
        workflowText: "image: mcr.microsoft.com/playwright:v1.64.1-noble",
      }),
    ).toEqual([
      expect.stringContaining("workflow Playwright image v1.64.1 != @playwright/test 1.65.1"),
    ]);
    expect(
      playwrightVersionViolations({
        pkg: { devDependencies: { "@playwright/test": "1.65.1" } },
        lock: {
          packages: {
            "node_modules/@playwright/test": { version: "1.65.1" },
            "node_modules/playwright": { version: "1.65.1" },
            "node_modules/playwright-core": { version: "1.65.1" },
          },
        },
        workflowText: "image: mcr.microsoft.com/playwright:v1.65.1-noble@sha256:abc",
      }),
    ).toEqual([]);
  });

  it("keeps backup restore upload limits wired to the shared constant", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    expect(read("next.config.ts")).toContain("MAX_BACKUP_UPLOAD_MB");
    expect(read("src/proxy.ts")).toContain("MAX_BACKUP_UPLOAD_BYTES");
    expect(read("src/app/api/backup/restore/route.ts")).toContain("MAX_BACKUP_UPLOAD_BYTES");
    expect(read("src/server/v3/multipart-upload.ts")).toContain("MAX_BACKUP_UPLOAD_BYTES");
  });

  it("flags missing mobile lockfile, tests, or CI job", () => {
    expect(
      mobileCiViolations({
        mobilePkg: { scripts: { typecheck: "tsc --noEmit", test: "vitest run" } },
        hasLockfile: false,
        workflowText: "",
        hasTests: false,
      }),
    ).toEqual([
      "mobile/package-lock.json is missing",
      "no workflow job runs the mobile typecheck/test scripts",
      "mobile has no test files",
    ]);
    expect(
      mobileCiViolations({
        mobilePkg: { scripts: { typecheck: "tsc --noEmit", test: "vitest run" } },
        hasLockfile: true,
        workflowText:
          "      - name: Mobile\n        working-directory: mobile\n        run: |\n          npm run typecheck\n          npm test\n",
        hasTests: true,
      }),
    ).toEqual([]);
  });
});
