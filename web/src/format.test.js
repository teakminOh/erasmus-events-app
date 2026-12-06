import { describe, expect, it } from 'vitest';
import { startLabel, when } from './format.js';

const now = new Date(2026, 11, 7, 9, 0); // Monday 7 December 2026, 09:00 local time
// How often a weekday name appears, in whatever locale the tests run in.
const weekdays = (text, ...dates) => dates.map(d => new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d))
  .reduce((count, name) => count + text.split(name).length - 1, 0);

describe('event dates', () => {
  it('shows the date once when an event ends the same day', () => {
    const start = new Date(2026, 11, 7, 19, 30);
    const text = when(start.toISOString(), new Date(2026, 11, 7, 22, 30).toISOString(), now);
    expect(weekdays(text, start)).toBe(1);
    expect(text).toMatch(/30/);
  });

  it('shows both days when an event goes on overnight', () => {
    const start = new Date(2026, 11, 12, 23);
    const end = new Date(2026, 11, 13, 3);
    const text = when(start.toISOString(), end.toISOString(), now);
    expect(weekdays(text, start, end)).toBe(2);
    expect(text).toMatch(/13/);
  });

  it('says today and tomorrow on cards, and the weekday after that', () => {
    expect(startLabel(new Date(2026, 11, 7, 19, 30).toISOString(), now)).toMatch(/^Today, /);
    expect(startLabel(new Date(2026, 11, 8, 10).toISOString(), now)).toMatch(/^Tomorrow, /);
    const later = startLabel(new Date(2026, 11, 14, 18, 30).toISOString(), now);
    expect(later).not.toMatch(/Today|Tomorrow|2026/);
    expect(later).toMatch(/14/);
  });

  it('adds the year for an event next year', () => {
    expect(startLabel(new Date(2027, 0, 20, 18).toISOString(), now)).toMatch(/2027/);
  });

  it('adds the year when an event goes on into next year', () => {
    const text = when(new Date(2026, 11, 31, 22).toISOString(), new Date(2027, 0, 1, 4).toISOString(), now);
    expect(text).toMatch(/2027/);
  });

  it('still shows the dates in browsers without formatRange', () => {
    const formatRange = Intl.DateTimeFormat.prototype.formatRange;
    delete Intl.DateTimeFormat.prototype.formatRange;
    try {
      const start = new Date(2026, 11, 7, 19, 30);
      const text = when(start.toISOString(), new Date(2026, 11, 7, 22, 30).toISOString(), now);
      expect(text).toContain(' – ');
      expect(weekdays(text, start)).toBe(2);
    } finally { Intl.DateTimeFormat.prototype.formatRange = formatRange; }
  });
});
