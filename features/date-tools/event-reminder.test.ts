import { describe, expect, it } from 'vitest';
import { daysUntil, parseEventDate, parseStoredEvents, saveEventList } from './event-reminder';

const date = new Date('2026-12-25T21:30:03Z');
const event = { id: 'old', title: 'Test', date: '2026-12-26', description: '', createdAt: 1 };
describe('local event list', () => {
  it('counts Tehran civil dates at midnight', () => {
    expect(daysUntil('2026-12-25', date)).toBe(-1);
    expect(daysUntil('2026-12-26', date)).toBe(0);
    expect(daysUntil('2026-12-27', date)).toBe(1);
  });
  it('accepts strict solar dates and digits, not invalid dates', () => {
    expect(parseEventDate('۱۴۰۵/۱۰/۰۵', 'jalali')).toBe('2026-12-26');
    expect(parseEventDate('2025-02-29', 'gregorian')).toBeNull();
    expect(parseEventDate('1405/12/30', 'jalali')).toBeNull();
  });
  it('preserves valid legacy events, refuses malformed storage', () => {
    expect(parseStoredEvents(JSON.stringify([event]))).toEqual([event]);
    expect(() => parseStoredEvents('{}')).toThrow();
    expect(() =>
      parseStoredEvents(JSON.stringify([event, { ...event, id: 'bad', date: '2025-02-29' }])),
    ).toThrow();
  });
  it('does not pretend to save if storage fails', () => {
    const storage = {
      setItem() {
        throw new Error('quota');
      },
    };
    expect(() => saveEventList(storage, [event])).toThrow();
  });
});
