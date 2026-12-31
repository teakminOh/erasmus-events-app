import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Feed from './Feed.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

const student = { id: 'me', role: 'STUDENT' };
const party = { id: 'e1', title: 'Welcome Party', category: { id: 'c1', name: 'Parties' }, startsAt: '2099-12-10T20:00:00Z',
  endsAt: '2099-12-10T23:00:00Z', place: { name: 'Bar' }, price: '0', status: 'PUBLISHED', goingCount: 2, subscribed: false };
const emre = { id: 'p1', firstName: 'Emre', languages: [], hasPhoto: false, message: 'Coffee?',
  event: { id: 'e1', title: 'Welcome Party', startsAt: party.startsAt } };
const show = (user = student) => render(<Feed token="jwt" user={user} onProfile={vi.fn()} onExpire={vi.fn()} />);
const tabs = () => screen.getByRole('navigation', { name: 'Main' });

describe('Tabs', () => {
  beforeEach(() => {
    request.mockReset().mockImplementation(async path => {
      if (path === '/friends') return { friends: [], requests: [emre], sent: [] };
      if (path === '/chats') return { items: [{ id: 'p2', firstName: 'Jonas', canWrite: true, last: null, unread: 1 }] };
      if (path === '/chats/p2/messages') return { canWrite: true, items: [], more: false };
      if (path === '/categories') return [];
      if (path === '/events/e1') return party;
      return { items: path.startsWith('/events') && !path.includes('kind=PLAN') ? [party] : [], nextCursor: null };
    });
  });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('counts who waits, and shows one screen at a time', async () => {
    show();
    const people = within(tabs()).getByRole('button', { name: /^People/ });
    await waitFor(() => expect(people).toHaveTextContent('People 1 waiting for you'));
    expect(within(tabs()).getByRole('button', { name: 'Discover' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).not.toBeInTheDocument();

    await userEvent.click(people);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('People');
    expect(screen.getByRole('region', { name: 'Waiting for you' })).toBeInTheDocument();
    expect(location.search).toBe('?tab=people');
  });

  it('returns from an event to the tab it was opened from, and a tap on a tab leaves the event', async () => {
    history.replaceState(null, '', '/?tab=people');
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Invites you to Welcome Party/ }));
    await userEvent.click(await screen.findByRole('button', { name: '← People' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('People');

    await userEvent.click(screen.getByRole('button', { name: /Invites you to Welcome Party/ }));
    await screen.findByRole('button', { name: '← People' });
    await userEvent.click(within(tabs()).getByRole('button', { name: 'Discover' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Plans and events');
    expect(location.search).toBe('');
  });

  it('opens a chat from its address, and a tap on Messages goes back to the list', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    history.replaceState(null, '', '/?tab=messages&chat=p2');
    show();
    expect(await screen.findByRole('log', { name: 'Messages with Jonas' })).toBeInTheDocument();
    const tab = within(tabs()).getByRole('button', { name: /^Messages/ });
    await waitFor(() => expect(tab).toHaveTextContent('1 with new messages'));
    await userEvent.click(tab);
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(location.search).toBe('?tab=messages');
    vi.unstubAllGlobals();
  });

  it('keeps the filters while on another tab, and follows the browser’s back button', async () => {
    history.replaceState(null, '', '/?q=party');
    show();
    await userEvent.click(within(tabs()).getByRole('button', { name: /People/ }));
    expect(location.search).toBe('?q=party&tab=people');

    act(() => {
      history.replaceState(null, '', '/?q=party');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Plans and events');
    expect(screen.getByRole('searchbox')).toHaveValue('party');

    act(() => {
      history.replaceState(null, '', '/?q=hike');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('searchbox')).toHaveValue('hike');
    await waitFor(() => expect(request).toHaveBeenCalledWith('/events?q=hike', expect.anything()));
  });

  it('gives organisers the one page they had, whatever the address says', async () => {
    history.replaceState(null, '', '/?tab=people');
    show({ id: 'o1', role: 'ORGANISER' });
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Plans and events');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
