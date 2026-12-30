import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Feed from './Feed.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const party = {
  id: 'e1', title: 'Welcome Party', description: '', category: { id: 'c1', name: 'Parties' },
  startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z', place: { name: 'Student Union Bar', address: '' },
  price: '0', status: 'PUBLISHED', goingCount: 2, subscribed: false
};

// Answers the category list and returns the same feed page for every GET /events.
function feed(page) {
  request.mockImplementation(async path => path === '/categories' ? [] : page);
}

function apiError(status, message) {
  return Object.assign(new Error(message), { status });
}

describe('Feed', () => {
  beforeEach(() => { request.mockReset(); });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('lists upcoming events with their going count', async () => {
    feed({ items: [party], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    expect(await screen.findByRole('button', { name: /Welcome Party/ })).toHaveTextContent('2 going');
    expect(request).toHaveBeenCalledWith('/events', expect.objectContaining({ token: 'jwt' }));
  });

  it('groups events by category, and "load more" adds to the right section (F4)', async () => {
    const futsal = { ...party, id: 'e2', title: 'Futsal Tournament', category: { id: 'c2', name: 'Sports' } };
    const afterParty = { ...party, id: 'e3', title: 'After Party' };
    const pages = [{ items: [futsal, party], nextCursor: 'e1' }, { items: [afterParty], nextCursor: null }];
    request.mockImplementation(async path => path === '/categories' ? [] : pages.shift());
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    const sections = await screen.findAllByRole('region');
    expect(sections.map(section => section.getAttribute('aria-labelledby'))).toEqual(['category-c2', 'category-c1']);
    expect(screen.getByRole('heading', { level: 2, name: 'Sports' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Load more events' }));

    const parties = await screen.findByRole('region', { name: 'Parties' });
    await vi.waitFor(() => expect(parties.querySelectorAll('li')).toHaveLength(2));
    expect(screen.getAllByRole('region')).toHaveLength(2);
  });

  it('says when there are no events', async () => {
    feed({ items: [], nextCursor: null });
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByText('No upcoming events yet.')).toBeInTheDocument();
  });

  it('signs the student out when the token is rejected', async () => {
    request.mockRejectedValue(apiError(401, 'Unauthorized'));
    const onExpire = vi.fn();
    render(<Feed token="expired" onExpire={onExpire} />);
    await vi.waitFor(() => expect(onExpire).toHaveBeenCalledOnce());
  });

  it('offers to try again when the feed fails to load', async () => {
    request.mockRejectedValue(apiError(503, 'Service unavailable'));
    render(<Feed token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('opens the event from a link such as the change email, and going back returns to the list (#45)', async () => {
    history.replaceState(null, '', '/?event=e1');
    const moved = { ...party, changedAt: '2026-12-01T10:00:00Z', place: { name: 'University Sports Hall', address: '' } };
    request.mockImplementation(async path => {
      if (path === '/categories') return [];
      if (path === '/events/e1') return moved;
      return { items: [party], nextCursor: null };
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome Party' })).toBeInTheDocument();
    expect(screen.getByText('The time or place changed')).toBeInTheDocument();
    expect(screen.getByText(/University Sports Hall/)).toBeInTheDocument();
    expect(location.search).toBe('');

    await userEvent.click(screen.getByRole('button', { name: '← All events' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Plans and events' })).toBeInTheDocument();
  });

  it('keeps the filters when it removes the event link', async () => {
    history.replaceState(null, '', '/?q=party&event=e1');
    request.mockImplementation(async path => {
      if (path === '/categories') return [];
      if (path === '/events/e1') return party;
      return { items: [party], nextCursor: null };
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await screen.findByRole('heading', { level: 1, name: 'Welcome Party' });
    expect(location.search).toBe('?q=party');
  });

  it('explains when a linked event no longer exists', async () => {
    history.replaceState(null, '', '/?event=gone');
    request.mockImplementation(async path => {
      if (path === '/categories') return [];
      if (path === '/events/gone') throw apiError(404, 'Event not found');
      return { items: [party], nextCursor: null };
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('This event is no longer available.');
    expect(await screen.findByRole('button', { name: /Welcome Party/ })).toBeInTheDocument();
    expect(location.search).toBe('');
  });

  it('opens an event, joins it and then leaves it again', async () => {
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/categories') return [];
      if (path === '/events') return { items: [party], nextCursor: null };
      if (path === '/events/e1') return party;
      if (options.method === 'PUT') return { ...party, goingCount: 3, subscribed: true };
      if (options.method === 'DELETE') return party;
      throw new Error('Unexpected request ' + path);
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'I’m going' }));
    expect(await within(screen.getByRole('main')).findByText('3 going')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Not going anymore' }));
    expect(await within(screen.getByRole('main')).findByText('2 going')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I’m going' })).toBeEnabled();
  });

  it('refreshes the event and shows the message when joining conflicts', async () => {
    // The student joined in another tab: the page still says "I'm going", but the API answers 409.
    let joinedElsewhere = false;
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/categories') return [];
      if (path === '/events') return { items: [party], nextCursor: null };
      if (options.method === 'PUT') {
        joinedElsewhere = true;
        throw apiError(409, 'You are already subscribed to this event');
      }
      return joinedElsewhere ? { ...party, goingCount: 3, subscribed: true } : party;
    });
    render(<Feed token="jwt" onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'I’m going' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already subscribed');
    // The feed stays in the page, hidden, under the event; only the event is shown.
    expect(within(screen.getByRole('main')).getByText('3 going')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not going anymore' })).toBeEnabled();
  });

  it('names the friends going, and updates them when a friendship changes (F9)', async () => {
    let friends = [{ id: 'p1', firstName: 'Ana', languages: [], hasPhoto: false }];
    request.mockImplementation(async path => {
      if (path === '/categories') return [];
      if (path === '/friends') return { friends, requests: [], sent: [], invites: [] };
      if (path === '/events/e1') return { ...party, friendsGoing: ['Ana'] };
      if (path.startsWith('/events?kind=PLAN')) return { items: [], nextCursor: null };
      if (path.startsWith('/events')) return { items: [{ ...party, friendsGoing: friends.map(f => f.firstName) }], nextCursor: null };
      return { items: [] };
    });
    render(<Feed token="jwt" user={{ id: 'me', role: 'STUDENT' }} onExpire={vi.fn()} />);
    const card = await screen.findByRole('button', { name: /Welcome Party/ });
    expect(card).toHaveTextContent('Ana is going');
    // Opening the event replaces the card with the event's own answer.
    await userEvent.click(card);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome Party' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '← All events' }));
    expect(screen.getByRole('button', { name: /Welcome Party/ })).toHaveTextContent('Ana is going');

    friends = [];
    dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Welcome Party/ })).not.toHaveTextContent('Ana is going'));
    expect(request).toHaveBeenCalledWith('/events?limit=20', { token: 'jwt' });
  });
});
