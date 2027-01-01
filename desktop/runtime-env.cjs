// Pure environment builder for the desktop shell's server child. Cloud/server overrides from the
// surrounding terminal must never leak into a desktop install; the desktop profile is explicit.
const CLOUD_SETTING =
  /^(?:VERCEL|VERCEL_.*|PENNY_DATABASE_APP_URL|PENNY_CRON_SECRET|PENNY_DATABASE_SSL|NEON_.*)$/i;

function isCloudSetting(key) {
  return typeof key === "string" && CLOUD_SETTING.test(key);
}

function buildDesktopEnv(baseEnv, overrides = {}) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv ?? {})) {
    if (value === undefined || isCloudSetting(key)) continue;
    env[key] = value;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else if (value !== null) env[key] = value;
  }
  return env;
}

module.exports = { buildDesktopEnv, isCloudSetting };
