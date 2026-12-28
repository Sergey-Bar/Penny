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
  if (process.argv.includes("--probe")) {
    await import("@/server/scrapers");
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

  if (job.hapoalimSms === true) {
    if (job.provider !== "hapoalim" || !job.manualTwoFactor || !process.send) {
      reply({ ok: false, retryable: false });
      return;
    }
    const { scrapeHapoalimSms } = await import("@/server/scrapers/hapoalim-sms");
    const ask = () =>
      new Promise((resolve, reject) => {
        process.once("message", (reply) => {
          if (typeof reply?.code === "string") resolve(reply.code);
          else reject(new Error("Verification unavailable"));
        });
        process.send("hapoalim-sms");
      });
    // Device state travels solely over the private IPC channel, outside stdout and ScrapeResult.
    const remember =
      job.rememberDevice === true
        ? (token) =>
            new Promise((resolve, reject) => {
              process.send({ type: "hapoalim-device", token }, (error) =>
                error ? reject(error) : resolve(),
              );
            })
        : undefined;
    const result = await scrapeHapoalimSms(job.credentials, new Date(job.startDate), ask, remember);
    reply({ ok: true, result });
    process.disconnect();
    return;
  }

  const mod = await import("@/server/scrapers");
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
