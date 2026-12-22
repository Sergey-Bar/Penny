// Persisted localhost port for the desktop shell. Pure helpers so startup and tests share the
// same rules: the first launch prefers 41234, later launches reuse the saved port, and an occupied
// port falls through to the next free one while keeping the chosen origin stable when possible.
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_PORT = 41234;
const MIN_PORT = 1024;
const MAX_PORT = 65535;

function isValidPort(value) {
  return Number.isInteger(value) && value >= MIN_PORT && value <= MAX_PORT;
}

function readSavedPort(file) {
  try {
    const value = Number(JSON.parse(fs.readFileSync(file, "utf8"))?.port);
    return isValidPort(value) ? value : null;
  } catch {
    return null;
  }
}

function writeSavedPort(file, port) {
  if (!isValidPort(port)) return false;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ port }, null, 2)}\n`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Picks the port to bind: the saved port if free, otherwise the next free port starting from it
 * (or the default 41234 on first launch). For phone/LAN mode a changed port would break the phone
 * URL, so it fails instead of silently moving; callers report that as "another app is using it".
 */
async function chooseStablePort({ host, lan, portFile, freePort }) {
  const saved = readSavedPort(portFile);
  const preferred = saved ?? DEFAULT_PORT;
  for (let offset = 0; offset < 20; offset += 1) {
    const candidate = preferred + offset;
    if (candidate > MAX_PORT) break;
    try {
      const port = await freePort(candidate, host, true);
      writeSavedPort(portFile, port);
      return { port, changed: port !== preferred, preferred };
    } catch {
      // Try the next port.
    }
  }
  if (lan) throw new Error("Phone access needs a stable port");
  const fallback = await freePort(0, host, true);
  writeSavedPort(portFile, fallback);
  return { port: fallback, changed: true, preferred };
}

module.exports = {
  DEFAULT_PORT,
  isValidPort,
  readSavedPort,
  writeSavedPort,
  chooseStablePort,
};
