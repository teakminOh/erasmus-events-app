import { describe, expect, it } from 'vitest';
import { startLabel, when } from './format.js';

const now = new Date(2026, 11, 7, 9, 0); // Monday 7 December 2026, 09:00 local time

describe('event dates', () => {
  it('shows the date once when an event ends the same day', () => {
    const text = when(new Date(2026, 11, 7, 19, 30).toISOString(), new Date(2026, 11, 7, 22, 30).toISOString(), now);
    expect(text.match(/7/g)).toHaveLength(1);
    expect(text).toMatch(/19:30|7:30/);
  });

  it('shows both days when an event goes on overnight', () => {
    const text = when(new Date(2026, 11, 12, 23).toISOString(), new Date(2026, 11, 13, 3).toISOString(), now);
    expect(text).toMatch(/12/);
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
});
