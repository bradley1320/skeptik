// Calendar days in the user's time zone. The server runs in UTC, so a scan at 8 pm in
// Chicago is already the next day by its clock, while the history list shows it on the
// user's own day. The analytics chart and the CSV export count days the same way the list
// does by taking the browser's IANA zone from the request.

const formatters = new Map();

/** The zone's canonical name if Intl knows it, else UTC. Anything else is ignored. */
function resolveTimeZone(tz) {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return 'UTC';
  try {
    // Canonical spelling ('america/chicago' is accepted too), so the formatter cache holds
    // one entry per real zone however the request spells it.
    return new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

function partsIn(date, timeZone) {
  let fmt = formatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, fmt);
  }
  const parts = {};
  for (const { type, value } of fmt.formatToParts(date)) parts[type] = Number(value);
  return parts;
}

/** 'YYYY-MM-DD' of `date` as a calendar in `timeZone` reads it. */
function dayKey(date, timeZone) {
  const p = partsIn(date, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day)).toISOString().slice(0, 10);
}

/** The day keys from `daysBack` days before today through today, oldest first. */
function recentDayKeys(daysBack, timeZone, now = new Date()) {
  const p = partsIn(now, timeZone);
  const keys = [];
  for (let i = daysBack; i >= 0; i--) {
    keys.push(new Date(Date.UTC(p.year, p.month - 1, p.day - i)).toISOString().slice(0, 10));
  }
  return keys;
}

/** The instant local midnight began, `daysBack` days before today in `timeZone`. */
function startOfDay(daysBack, timeZone, now = new Date()) {
  const p = partsIn(now, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day - daysBack);
  // The zone's offset at that midnight, applied twice so a DST change in between settles.
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const q = partsIn(new Date(t), timeZone);
    const offset = Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second) - Math.floor(t / 1000) * 1000;
    t = wall - offset;
  }
  return new Date(t);
}

module.exports = { resolveTimeZone, dayKey, recentDayKeys, startOfDay };
