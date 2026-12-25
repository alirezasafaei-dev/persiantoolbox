import { afterEach, expect, it, vi } from 'vitest';
import { getTehranCreditPeriods } from '@/lib/server/tehran-credit-period';

afterEach(() => vi.unstubAllEnvs());

it.each(['UTC', 'America/New_York', 'Asia/Tehran', 'Pacific/Auckland'])(
  'uses exact Tehran instant regardless of host timezone %s',
  (tz) => {
    vi.stubEnv('TZ', tz);
    const before = Date.UTC(2026, 11, 31, 20, 29, 59, 999);
    const after = before + 1;
    const beforePeriod = getTehranCreditPeriods(before);
    expect(beforePeriod).toEqual({
      dayStart: Date.UTC(2026, 11, 30, 20, 30),
      nextDayStart: after,
      monthStart: Date.UTC(2026, 10, 30, 20, 30),
      nextMonthStart: after,
    });
    const afterPeriod = getTehranCreditPeriods(after);
    expect(afterPeriod).toEqual({
      dayStart: after,
      nextDayStart: Date.UTC(2027, 0, 1, 20, 30),
      monthStart: after,
      nextMonthStart: Date.UTC(2027, 0, 31, 20, 30),
    });
    expect(getTehranCreditPeriods(after + 987)).toEqual(afterPeriod);
  },
);

it('uses Gregorian month boundary consistently with the published existing quota rule', () => {
  expect(getTehranCreditPeriods(Date.UTC(2028, 1, 29, 12)).nextMonthStart).toBe(
    Date.UTC(2028, 1, 29, 20, 30),
  );
});
