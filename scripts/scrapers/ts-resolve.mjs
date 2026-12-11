/**
 * Resolve-only loader for the isolated scraper process.
 *
 * The app source uses `@/` aliases and extensionless relative imports, which Node's ESM resolver
 * does not understand. This hook only rewrites those specifiers; Node then strips/transforms the
 * TypeScript itself (`--experimental-transform-types`). `server-only` is a build-time marker, so it
 * becomes an empty module here. No dependency and no build step are needed.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".json"];

const NEXT_SERVER_SHIM =
  "data:text/javascript," +
  encodeURIComponent(
    "export class NextRequest extends Request {}" +
      "export class NextResponse extends Response {" +
      "static json(body, init = {}) { return new NextResponse(JSON.stringify(body), { status: init.status ?? 200, headers: { 'content-type': 'application/json', ...(init.headers || {}) } }); }" +
      "static redirect(url, status = 307) { return new NextResponse(null, { status, headers: { location: String(url) } }); }" +
      "}",
  );

function firstFile(base) {
  for (const extension of EXTENSIONS) {
    const candidate = `${base}${extension}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  for (const extension of EXTENSIONS.slice(1)) {
    const candidate = path.join(base, `index${extension}`);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  // Node hands the entry point and already-resolved URLs back as a URL string.
  if (/^file:/i.test(specifier)) {
    try {
      return { url: new URL(specifier).href, shortCircuit: true };
    } catch {
      const raw = specifier.replace(/^file:\/*/i, "").replace(/\\/g, "/");
      return { url: pathToFileURL(raw).href, shortCircuit: true };
    }
  }
  if (specifier === "server-only") {
    return { url: "data:text/javascript,export{}", shortCircuit: true };
  }
  if (specifier === "next/server") {
    return { url: NEXT_SERVER_SHIM, shortCircuit: true };
  }

  let base = null;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:")
  ) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (base) {
    const file = firstFile(base);
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  // An absolute Windows path can reach the hook before the default resolver sees it.
  if (/^[A-Za-z]:[\\/]/.test(specifier)) {
    return { url: pathToFileURL(specifier).href, shortCircuit: true };
  }
  return next(specifier, context);
}
