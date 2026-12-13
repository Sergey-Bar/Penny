/**
 * v2 stores Israel wall-clock timestamps without an offset. v3 uses `timestamptz`, so the ETL and
 * the verification must apply the same Asia/Jerusalem offset (including DST) before comparing.
 */
const FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jerusalem",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function offsetMinutes(utc: Date): number {
  const parts = Object.fromEntries(
    FORMAT.formatToParts(utc)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return (wall - utc.getTime()) / 60_000;
}

/** Converts an unzoned `YYYY-MM-DDTHH:mm:ss[.SSS]` wall time to a UTC ISO string. */
export function israelWallTimeToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(
    value.trim(),
  );
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "0", millis = "0"] = match;
  const guess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(millis.padEnd(3, "0")),
  );
  let utc = guess - offsetMinutes(new Date(guess)) * 60_000;
  const secondOffset = offsetMinutes(new Date(utc));
  utc = guess - secondOffset * 60_000;
  return new Date(utc).toISOString();
}

export function canonicalIsraelTimestamp(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const text = String(value).trim();
  const wall = israelWallTimeToIso(text);
  if (wall) return wall;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString();
}
