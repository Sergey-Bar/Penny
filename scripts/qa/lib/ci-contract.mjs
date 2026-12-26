// Pure CI-contract checks shared by check-repo-hygiene.mjs and its unit tests.

/** Every root playwright*.config.ts must be reachable from a workflow through a package script or path. */
export function playwrightConfigViolations({ configFiles, scripts, workflowText }) {
  const failures = [];
  for (const configFile of configFiles) {
    const scriptNames = Object.entries(scripts ?? {})
      .filter(([, command]) => {
        if (typeof command !== "string") return false;
        if (configFile === "playwright.config.ts")
          return /(^|\s)playwright test(\s|$)/.test(command) && !command.includes("--config");
        return command.includes(configFile);
      })
      .map(([name]) => name);
    const calledByScript = scriptNames.some((name) => workflowText.includes(`npm run ${name}`));
    if (!calledByScript && !workflowText.includes(configFile))
      failures.push(
        `playwright config ${configFile} is not referenced by any workflow` +
          (scriptNames.length ? ` (scripts: ${scriptNames.join(", ")})` : ""),
      );
  }
  return failures;
}

/** @playwright/test, playwright and playwright-core must resolve to the same version everywhere. */
export function playwrightVersionViolations({ pkg, lock, workflowText = "" }) {
  const failures = [];
  const declared =
    pkg.devDependencies?.["@playwright/test"] ?? pkg.dependencies?.["@playwright/test"];
  if (typeof declared !== "string" || !/^\d+\.\d+\.\d+$/.test(declared))
    return ["@playwright/test must be pinned to an exact version"];
  const expected = declared;
  for (const name of ["@playwright/test", "playwright", "playwright-core"]) {
    const entry = lock.packages?.[`node_modules/${name}`];
    if (!entry) failures.push(`${name} is missing from package-lock.json`);
    else if (entry.version !== expected)
      failures.push(`${name} ${entry.version} != @playwright/test ${expected}`);
    const override = pkg.overrides?.[name];
    if (override != null && override !== expected)
      failures.push(`package.json overrides ${name} to ${override} instead of ${expected}`);
  }
  for (const match of workflowText.matchAll(/mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)/g))
    if (match[1] !== expected)
      failures.push(`workflow Playwright image v${match[1]} != @playwright/test ${expected}`);
  return failures;
}

/** The mobile app needs a lockfile and a CI job that runs its typecheck and tests. */
export function mobileCiViolations({ mobilePkg, hasLockfile, workflowText, hasTests }) {
  const failures = [];
  if (!mobilePkg) return failures;
  if (!hasLockfile) failures.push("mobile/package-lock.json is missing");
  for (const script of ["typecheck", "test"])
    if (typeof mobilePkg.scripts?.[script] !== "string")
      failures.push(`mobile/package.json has no ${script} script`);
  const job =
    workflowText.includes("working-directory: mobile") ||
    /npm (?:--prefix mobile|run [^\n]*--prefix mobile)/.test(workflowText);
  if (!job) failures.push("no workflow job runs the mobile typecheck/test scripts");
  else if (!workflowText.includes("typecheck") || !/npm (?:run )?test\b/.test(workflowText))
    failures.push("the mobile workflow job must run typecheck and test");
  if (!hasTests) failures.push("mobile has no test files");
  return failures;
}
