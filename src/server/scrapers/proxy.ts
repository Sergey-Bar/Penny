/**
 * Proxy settings for browser scrapers. Standard proxy environment variables (`HTTPS_PROXY`,
 * `NO_PROXY`, and the lowercase forms) are honoured by the isolated scraper child process and
 * passed to Chromium as `--proxy-server` / `--proxy-bypass-list`, so a self-hosted install can
 * egress through a proxy without touching any scraper code.
 */
export function chromiumProxyArgs(env: NodeJS.ProcessEnv = process.env): string[] {
  const proxy = env.HTTPS_PROXY ?? env.https_proxy ?? env.HTTP_PROXY ?? env.http_proxy;
  if (!proxy) return [];
  const args = [`--proxy-server=${proxy}`];
  const bypass = chromiumBypassList(env.NO_PROXY ?? env.no_proxy);
  if (bypass) args.push(`--proxy-bypass-list=${bypass}`);
  return args;
}

/** Convert a comma-separated NO_PROXY list into Chromium's semicolon-separated bypass list. */
export function chromiumBypassList(noProxy: string | undefined | null): string | null {
  if (!noProxy) return null;
  const rules: string[] = [];
  for (const raw of noProxy.split(",")) {
    const entry = raw.trim();
    if (!entry) continue;
    if (entry === "*") return "*";
    const host = entry
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
      .replace(/\/.*$/, "")
      .replace(/:\d+$/, "")
      .toLowerCase();
    if (!host) continue;
    rules.push(host);
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
    if (!host.startsWith(".") && !host.includes("*") && !isIp && host !== "localhost")
      rules.push(`*.${host}`);
  }
  const unique = [...new Set(rules)];
  return unique.length > 0 ? unique.join(";") : null;
}
