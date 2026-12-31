import { describe, expect, it } from 'vitest';
import { fromSearch, hasFilters, NO_FILTERS, quickDates, toApiQuery, toSearch } from './filters.js';

const filters = { categories: ['c1', 'c2'], q: 'movie night', place: 'union', from: '2026-12-01', to: '2026-12-31', free: true,
  kind: 'PLAN', stay: true, friends: true, view: 'date' };

describe('feed filters', () => {
  it('round-trips through the page URL', () => {
    expect(toSearch(filters)).toBe('?category=c1&category=c2&q=movie+night&place=union&from=2026-12-01&to=2026-12-31&free=1&kind=PLAN&stay=1&friends=1&view=date');
    expect(fromSearch(toSearch(filters))).toEqual(filters);
  });

  it('leaves the URL clean without filters', () => {
    expect(toSearch(NO_FILTERS)).toBe('');
    expect(fromSearch('')).toEqual(NO_FILTERS);
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ ...NO_FILTERS, free: true })).toBe(true);
    // Grouping by day is kept in the URL but is not a filter.
    expect(hasFilters({ ...NO_FILTERS, view: 'date' })).toBe(false);
  });

  it('turns the filters into the API parameters, with whole days and free meaning a price of 0', () => {
    const params = new URLSearchParams(toApiQuery(filters, 'next-page'));
    expect(params.getAll('category')).toEqual(['c1', 'c2']);
    expect(params.get('q')).toBe('movie night');
    expect(params.get('place')).toBe('union');
    expect(params.get('from')).toBe(new Date('2026-12-01T00:00:00').toISOString());
    expect(params.get('to')).toBe(new Date('2026-12-31T23:59:59.999').toISOString());
    expect(params.get('maxPrice')).toBe('0');
    expect(params.get('cursor')).toBe('next-page');
    expect(params.get('kind')).toBe('PLAN');
    expect(params.get('duringMyStay')).toBe('true');
    expect(params.get('friendsGoing')).toBe('true');
    expect(params.has('free')).toBe(false);
  });

  it('knows today and this weekend, also on a Sunday and at the end of a month', () => {
    expect(quickDates(new Date(2027, 0, 28, 23, 30))).toEqual({ today: { from: '2027-01-28', to: '2027-01-28' },
      weekend: { from: '2027-01-30', to: '2027-01-31' } });
    expect(quickDates(new Date(2027, 0, 30)).weekend).toEqual({ from: '2027-01-30', to: '2027-01-31' });
    expect(quickDates(new Date(2027, 7, 1)).weekend).toEqual({ from: '2027-07-31', to: '2027-08-01' });
  });

  it('sends no parameters without filters', () => {
    expect(toApiQuery(NO_FILTERS)).toBe('');
  });
});
