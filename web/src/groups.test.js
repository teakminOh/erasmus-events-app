import { describe, expect, it } from 'vitest';
import { groupByCategory } from './groups.js';

const parties = { id: 'c1', name: 'Parties' };
const sports = { id: 'c2', name: 'Sports' };
const event = (id, category) => ({ id, category });

describe('groupByCategory', () => {
  it('orders sections by their soonest event and keeps each section soonest first', () => {
    // The API returns the feed soonest first.
    const feed = [event('sports-1', sports), event('party-1', parties), event('sports-2', sports), event('party-2', parties)];

    const sections = groupByCategory(feed);

    expect(sections.map(section => section.name)).toEqual(['Sports', 'Parties']);
    expect(sections[0].items.map(item => item.id)).toEqual(['sports-1', 'sports-2']);
    expect(sections[1].items.map(item => item.id)).toEqual(['party-1', 'party-2']);
  });

  it('has no sections for an empty feed', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});
