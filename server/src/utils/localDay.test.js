const { resolveTimeZone, dayKey, recentDayKeys, startOfDay } = require('./localDay');

describe('localDay', () => {
  // 02:30 UTC on 10 March is still the evening of 9 March in Chicago.
  const evening = new Date('2026-03-10T02:30:00Z');

  test('a day is read in the given zone, not the server clock', () => {
    expect(dayKey(evening, 'America/Chicago')).toBe('2026-03-09');
    expect(dayKey(evening, 'UTC')).toBe('2026-03-10');
    expect(dayKey(evening, 'Asia/Tokyo')).toBe('2026-03-10');
  });

  test('an unknown or oversized zone falls back to UTC', () => {
    expect(resolveTimeZone('America/Chicago')).toBe('America/Chicago');
    expect(resolveTimeZone('america/CHICAGO')).toBe('America/Chicago');
    expect(resolveTimeZone('Mars/Olympus_Mons')).toBe('UTC');
    expect(resolveTimeZone('')).toBe('UTC');
    expect(resolveTimeZone(undefined)).toBe('UTC');
    expect(resolveTimeZone(['America/Chicago'])).toBe('UTC');
    expect(resolveTimeZone('A'.repeat(65))).toBe('UTC');
  });

  test('recent days end on the local today and count back across a month end', () => {
    const keys = recentDayKeys(30, 'America/Chicago', evening);
    expect(keys).toHaveLength(31);
    expect(keys[30]).toBe('2026-03-09');
    expect(keys[0]).toBe('2026-02-07');
  });

  test('local midnight is found across a daylight saving change', () => {
    // Chicago moved to CDT (UTC-5) on 8 March 2026; 30 days earlier it was CST (UTC-6).
    const now = new Date('2026-03-20T15:00:00Z');
    expect(startOfDay(0, 'America/Chicago', now).toISOString()).toBe('2026-03-20T05:00:00.000Z');
    expect(startOfDay(30, 'America/Chicago', now).toISOString()).toBe('2026-02-18T06:00:00.000Z');
    expect(startOfDay(0, 'UTC', now).toISOString()).toBe('2026-03-20T00:00:00.000Z');
  });
});
