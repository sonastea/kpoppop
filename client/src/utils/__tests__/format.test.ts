import { afterEach, expect, test, vi } from 'vitest';
import { dayName, shortDate } from '../format';

afterEach(() => void vi.useRealTimers());

test.each([
  ['2026-01-01T00:05:00', '12:05 AM'],
  ['2025-12-31T23:59:00', 'Yesterday'],
  ['2025-12-30T12:00:00', 'Dec 30, 2025'],
  ['2026-03-04T12:00:00', 'Mar 4'],
])('%s is shown as %s', (date, expected) => {
  vi.useFakeTimers({ now: new Date('2026-01-01T15:38:00') });
  expect(shortDate(date)).toBe(expected);
});

test.each([
  ['2026-01-01T00:05:00', 'Today'],
  ['2025-12-31T23:59:00', 'Yesterday'],
  ['2025-12-30T00:00:00', 'Tuesday'],
  ['2025-12-26T12:00:00', 'Friday'],
  ['2025-12-25T23:59:00', 'Dec 25, 2025'],
  ['2026-03-04T12:00:00', 'Mar 4'],
])('%s was on %s', (date, expected) => {
  vi.useFakeTimers({ now: new Date('2026-01-01T15:38:00') });
  expect(dayName(date)).toBe(expected);
});
