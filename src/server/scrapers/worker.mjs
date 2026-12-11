/**
 * The isolated scraper process.
 *
 * Started by `src/server/scrapers/isolate.ts` with the resolver in `scripts/scrapers/ts-resolve.mjs`
 * and `--experimental-transform-types`. It receives the job as JSON on stdin, runs the same
 * `scrapeBank` the app uses, and writes one marked JSON line on stdout. Credentials never travel
 * through argv or the environment. Libraries that print to stdout cannot be mistaken for the
 * result because only the marker line is read.
 */
console.log = (...args) => console.error(...args);

const MARK = "__PENNY_SCRAPER_RESULT__";

function reply(payload) {
  process.stdout.write(`\n${MARK}${JSON.stringify(payload)}\n`);
}

async function main() {
  const mod = await import("@/server/scrapers");
  if (process.argv.includes("--probe")) {
    reply({ ok: true, probe: true });
    return;
  }

  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;

  let job;
  try {
    job = JSON.parse(input);
  } catch {
    reply({ ok: false, error: "The scraper job could not be read.", retryable: false });
    return;
  }

  try {
    const result = await mod.scrapeBank(
      job.workspaceId,
      job.provider,
      job.credentials ?? {},
      new Date(job.startDate),
      {
        manualTwoFactor: job.manualTwoFactor === true,
        workspaceShowBrowser: job.workspaceShowBrowser === true,
      },
    );
    reply({ ok: true, result });
  } catch (error) {
    reply({
      ok: false,
      error: mod.sanitizeScrapeError(error, job.credentials ?? {}),
      retryable: false,
    });
  }
}

main().catch((error) => {
  reply({
    ok: false,
    error: error instanceof Error ? error.message : "The isolated scraper crashed.",
    retryable: true,
  });
  process.exitCode = 1;
});
