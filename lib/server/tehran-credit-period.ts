import { TIMEZONE } from '@/lib/pricing/exportCredits';

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

function dateParts(timestamp: number) {
  const parts = formatter.formatToParts(new Date(timestamp));
  const value = (type: Intl.DateTimeFormatPartTypes) => {
    const part = parts.find((entry) => entry.type === type)?.value;
    if (part === undefined) {
      throw new Error('Missing Tehran calendar part');
    }
    return Number(part);
  };
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

function wallTime(timestamp: number): number {
  const p = dateParts(timestamp);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

// Convert Tehran local midnight to an absolute epoch. Work in whole seconds
// throughout: no host-time-zone interpretation or request-millisecond drift.
function tehranMidnight(year: number, month: number, day: number): number {
  const wall = Date.UTC(year, month - 1, day);
  let candidate = wall;
  for (let i = 0; i < 4; i++) {
    const offset = wallTime(candidate) - candidate;
    const adjusted = wall - offset;
    if (adjusted === candidate) {
      return candidate;
    }
    candidate = adjusted;
  }
  // Historical daylight-saving transitions can skip midnight. Locate the
  // start of the local calendar date using whole-second UTC bounds.
  let low = wall - 36 * 3600_000;
  let high = wall + 36 * 3600_000;
  while (high - low > 1000) {
    const middle = Math.floor((low + high) / 2000) * 1000;
    const p = dateParts(middle);
    if (Date.UTC(p.year, p.month - 1, p.day) >= wall) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return high;
}

export function getTehranCreditPeriods(at: number) {
  const { year, month, day } = dateParts(at);
  return {
    dayStart: tehranMidnight(year, month, day),
    nextDayStart: tehranMidnight(year, month, day + 1),
    monthStart: tehranMidnight(year, month, 1),
    nextMonthStart: tehranMidnight(year, month + 1, 1),
  };
}
