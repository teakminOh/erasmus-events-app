import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Feed from './Feed.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const event = (id, title) => ({ id, title, description: '', category: { id: 'c1', name: 'Culture' },
  startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z', place: { name: 'Student Union Bar', address: '' },
  price: '0', status: 'PUBLISHED', goingCount: 0, subscribed: false });
const categories = [{ id: 'c1', name: 'Culture', approved: true }, { id: 'c2', name: 'Sports', approved: true },
  { id: 'c3', name: 'Board games', approved: false }];

// Returns the given page for each GET /events call, by order.
function api(...pages) {
  request.mockImplementation(async path => {
    if (path === '/chats') return { items: [] };
    if (path === '/friends') return { friends: [], requests: [], sent: [], invites: [] };
    if (path === '/categories') return categories;
    return pages.length > 1 ? pages.shift() : pages[0];
  });
}
const eventCalls = () => request.mock.calls.map(([path]) => path).filter(path => path.startsWith('/events'));

describe('Feed filters (F5)', () => {
  beforeEach(() => { request.mockReset(); });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('combines the chosen filters, asks the API for them and keeps them in the URL', async () => {
    api({ items: [event('e1', 'Movie Night')], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'movie');
    await userEvent.type(screen.getByLabelText('Place'), 'union');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Culture' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Free events only' }));
    await userEvent.click(screen.getByRole('button', { name: 'Show events' }));

    const params = new URLSearchParams(eventCalls().at(-1).split('?')[1]);
    expect(params.getAll('category')).toEqual(['c1']);
    expect(params.get('q')).toBe('movie');
    expect(params.get('place')).toBe('union');
    expect(params.get('maxPrice')).toBe('0');
    expect(location.search).toBe('?category=c1&q=movie&place=union&free=1');
  });

  it('searches while typing, once after a pause, and keeps the cursor and a space being typed', async () => {
    api({ items: [event('e1', 'Movie Night')], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    await screen.findByRole('button', { name: /Movie Night/ });
    const search = screen.getByRole('searchbox', { name: 'Search' });
    await userEvent.type(search, 'movie ');
    await waitFor(() => expect(eventCalls()).toEqual(['/events', '/events?q=movie']));
    expect(search).toHaveFocus();
    expect(search).toHaveValue('movie ');
    await userEvent.type(search, 'night');
    await waitFor(() => expect(eventCalls().at(-1)).toBe('/events?q=movie+night'));
    expect(search).toHaveValue('movie night');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('filters with one tap on a chip, together with what was just typed, and a second tap removes it', async () => {
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" user={{ id: 'me', role: 'STUDENT' }} onExpire={vi.fn()} />);
    const chip = name => within(screen.getByRole('group', { name: 'Quick filters' })).getByRole('button', { name });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'x');
    await userEvent.click(chip('Friends going'));
    await waitFor(() => expect(eventCalls()).toContain('/events?q=x&friendsGoing=true'));
    expect(chip('Friends going')).toHaveAttribute('aria-pressed', 'true');
    // Today and this weekend replace each other.
    await userEvent.click(chip('Today'));
    await userEvent.click(chip('This weekend'));
    expect(chip('Today')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('This weekend')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(chip('This weekend'));
    await userEvent.click(chip('Friends going'));
    expect(location.search).toBe('?q=x');
  });

  it('drops a page of the old filters that arrives after the new ones', async () => {
    let answerOldPage;
    request.mockImplementation(path => {
      if (path === '/categories') return Promise.resolve([]);
      if (path.includes('cursor=')) return new Promise(resolve => { answerOldPage = resolve; });
      return Promise.resolve(path.includes('maxPrice') ? { items: [event('e3', 'Free Quiz')], nextCursor: null }
        : { items: [event('e1', 'Movie Night')], nextCursor: 'e1' });
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more events' }));
    await userEvent.click(screen.getByRole('button', { name: 'Free' }));
    await screen.findByRole('button', { name: /^Free Quiz/ });
    await act(async () => answerOldPage({ items: [event('e2', 'Old Concert')], nextCursor: 'e2' }));
    expect(screen.queryByText('Old Concert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more events' })).not.toBeInTheDocument();
  });

  it('shows the results of a search although an event was opened before they arrived', async () => {
    let answerSearch;
    request.mockImplementation(path => {
      if (path === '/categories') return Promise.resolve([]);
      if (path === '/friends') return Promise.resolve({ friends: [], requests: [], sent: [] });
      if (path === '/me/for-you') return Promise.resolve({ items: [{ eventId: 'e1', title: 'Picked Night', reason: 'Coming up soon', startsAt: '2099-12-10T20:00:00Z' }] });
      if (path === '/events/e1') return Promise.resolve(event('e1', 'Picked Night'));
      if (path.includes('maxPrice')) return new Promise(resolve => { answerSearch = resolve; });
      return Promise.resolve({ items: [], nextCursor: null });
    });
    render(<Feed token="jwt" user={{ id: 'me', role: 'STUDENT' }} onExpire={vi.fn()} />);
    const pick = await screen.findByRole('button', { name: 'Picked Night' });
    await userEvent.click(screen.getByRole('button', { name: 'Free' }));
    await userEvent.click(pick);
    await userEvent.click(await screen.findByRole('button', { name: '← All events' }));
    await act(async () => answerSearch({ items: [event('e3', 'Free Quiz')], nextCursor: null }));
    expect(screen.getByRole('button', { name: /^Free Quiz/ })).toBeInTheDocument();
  });

  it('a search that ends on another tab doesn’t leave that tab', async () => {
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" user={{ id: 'me', role: 'STUDENT' }} onExpire={vi.fn()} />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'x');
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /People/ }));
    await waitFor(() => expect(eventCalls()).toContain('/events?q=x'));
    expect(new URLSearchParams(location.search).get('tab')).toBe('people');
  });

  it('offers only approved categories', async () => {
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('checkbox', { name: 'Sports' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Board games' })).not.toBeInTheDocument();
  });

  it('starts from the filters in the URL', async () => {
    history.replaceState(null, '', '/?q=movie&free=1');
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await screen.findByText('No events match your filters.');
    expect(eventCalls()[0]).toBe('/events?q=movie&maxPrice=0');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('movie');
    expect(screen.getByRole('checkbox', { name: 'Free events only' })).toBeChecked();
  });

  it('shows "clear filters" when nothing matches, and clearing shows all events again', async () => {
    history.replaceState(null, '', '/?q=nothing');
    api({ items: [], nextCursor: null }, { items: [event('e1', 'Welcome Party')], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await screen.findByText('No events match your filters.');
    const clear = screen.getAllByRole('button', { name: 'Clear filters' });
    await userEvent.click(clear.at(-1));

    expect(await screen.findByRole('button', { name: /Welcome Party/ })).toBeInTheDocument();
    expect(eventCalls().at(-1)).toBe('/events');
    expect(location.search).toBe('');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  it('keeps the filters when loading more events', async () => {
    history.replaceState(null, '', '/?place=union');
    api({ items: [event('e1', 'First')], nextCursor: 'e1' }, { items: [event('e2', 'Second')], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Load more events' }));

    expect(await screen.findByRole('button', { name: /Second/ })).toBeInTheDocument();
    expect(eventCalls().at(-1)).toBe('/events?place=union&cursor=e1');
  });

  it('does not search with a "to" date before the "from" date', async () => {
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    await screen.findByText('No upcoming events yet.');
    const before = eventCalls().length;

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Show events' }));

    expect(screen.getByRole('alert')).toHaveTextContent('on or after the “from” date');
    expect(eventCalls()).toHaveLength(before);
  });

  it('groups the feed by day without asking the API again, and remembers it in the URL', async () => {
    const sport = { ...event('e2', 'Futsal'), category: { id: 'c2', name: 'Sports' }, startsAt: '2099-12-11T20:00:00Z' };
    api({ items: [event('e1', 'Movie Night'), sport], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Culture' })).toBeInTheDocument();
    const before = eventCalls().length;

    await userEvent.click(screen.getByRole('button', { name: 'By date' }));
    expect(screen.getByRole('button', { name: 'By date' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { level: 2, name: 'Culture' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).filter(h => /10|11/.test(h.textContent))).toHaveLength(2);
    expect(location.search).toBe('?view=date');
    expect(eventCalls()).toHaveLength(before);
    // Grouping is not a filter, so there is nothing to clear.
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('folds the detailed filters behind a button, open when some are in use', async () => {
    api({ items: [], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    const toggle = await screen.findByRole('button', { name: 'More filters' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Fewer filters' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('"See all plans" keeps the other filters, and tapping it again does not leave the feed loading', async () => {
    history.replaceState(null, '', '/?free=1');
    const plan = { ...event('p1', 'Coffee'), kind: 'PLAN', organiserId: 'host', hostName: 'Ana', placesLeft: null };
    api({ items: [plan], nextCursor: null });
    render(<Feed token="jwt" user={{ id: 'me', role: 'STUDENT' }} onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'See all plans' }));
    expect(new URLSearchParams(location.search).get('free')).toBe('1');
    expect(new URLSearchParams(location.search).get('kind')).toBe('PLAN');
    await waitFor(() => expect(document.querySelector('.events button.event')).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'See all plans' }));
    expect(screen.queryByText('Loading events…')).not.toBeInTheDocument();
    expect(document.querySelector('.events button.event')).toBeEnabled();
  });

  it('going back from an event keeps the loaded events, without asking the API again', async () => {
    api({ items: [event('e1', 'Movie Night')], nextCursor: 'c2' }, { items: [event('e2', 'Quiz')], nextCursor: null },
      event('e2', 'Quiz'));
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more events' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Quiz/ }));
    await userEvent.click(await screen.findByRole('button', { name: '← All events' }));
    const before = eventCalls().length;

    expect(screen.getByRole('button', { name: /^Movie Night/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Quiz/ })).toBeInTheDocument();
    expect(eventCalls()).toHaveLength(before);
  });
});
