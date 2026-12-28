// Replace the bank dependency before importing the real isolated worker.
// No transport, network calls or account access in this fixture.
import { register } from "node:module";
register(
  new URL(
    "data:text/javascript," +
      encodeURIComponent(`
export async function resolve(name,ctx,next) {
  if(name==="@sergienko4/israeli-bank-scrapers") return {url:${JSON.stringify(new URL("./hapoalim-sms-fake.mjs", import.meta.url).href)}, shortCircuit:true};
  return next(name,ctx);
}
`),
  ),
);
const dependency = await import("@sergienko4/israeli-bank-scrapers");
if (!dependency.syntheticFixture) throw new Error("Missing synthetic bank fixture");
await import("../../src/server/scrapers/worker.mjs");
