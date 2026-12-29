import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Feed from './Feed.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const event = (id, title) => ({ id, title, description: '', category: { id: 'c1', name: 'Parties' },
  startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z', place: { name: 'Bar', address: '' },
  price: '0', status: 'PUBLISHED', goingCount: 0, subscribed: false, organiserId: 'o1' });
const party = event('e1', 'Welcome Party');
const futsal = event('e2', 'Futsal Tournament');

// A small fake API that remembers which events the student hid.
function api() {
  const hiddenIds = new Set();
  request.mockImplementation(async (path, options = {}) => {
    if (path === '/categories') return [];
    if (path === '/friends') return { friends: [], requests: [], sent: [], invites: [] };
    if (path === '/me/for-you') return { items: [] };
    const hide = path.match(/^\/events\/(\w+)\/hidden$/);
    if (hide && options.method === 'PUT') { hiddenIds.add(hide[1]); return { hidden: true }; }
    if (hide && options.method === 'DELETE') { hiddenIds.delete(hide[1]); return { hidden: false }; }
    if (path === '/events/e1') return party;
    return { items: [party, futsal].filter(e => !hiddenIds.has(e.id)), nextCursor: null };
  });
}
const card = name => screen.queryByRole('button', { name: new RegExp(name) });

describe('"Not interested" (#38)', () => {
  beforeEach(() => { request.mockReset(); });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('hides an event from the feed and can undo it', async () => {
    api();
    render(<Feed token="jwt" user={{ id: 's1', role: 'STUDENT' }} onExpire={vi.fn()} />);
    await screen.findByRole('button', { name: /Welcome Party/ });

    const [hideParty] = screen.getAllByRole('button', { name: 'Not interested' });
    expect(hideParty).toHaveAccessibleDescription('Welcome Party');
    await userEvent.click(hideParty);

    expect(request).toHaveBeenCalledWith('/events/e1/hidden', expect.objectContaining({ method: 'PUT' }));
    const message = await screen.findByText(/is hidden from your feed/);
    expect(message).toHaveTextContent('“Welcome Party” is hidden from your feed.');
    expect(card('Welcome Party')).not.toBeInTheDocument();
    expect(card('Futsal Tournament')).toBeInTheDocument();

    await userEvent.click(within(document.querySelector('.snackbar-area')).getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: /Welcome Party/ })).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/events/e1/hidden', expect.objectContaining({ method: 'DELETE' }));
    expect(screen.queryByText(/is hidden from your feed/)).not.toBeInTheDocument();
  });

  it('hides from the event page and returns to the feed', async () => {
    api();
    render(<Feed token="jwt" user={{ id: 's1', role: 'STUDENT' }} onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    await screen.findByRole('heading', { level: 1, name: 'Welcome Party' });

    await userEvent.click(screen.getByRole('button', { name: 'Not interested' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Plans and events' })).toBeInTheDocument();
    expect(screen.getByText(/is hidden from your feed/)).toBeInTheDocument();
    expect(card('Welcome Party')).not.toBeInTheDocument();
  });

  it('can dismiss the message', async () => {
    api();
    render(<Feed token="jwt" user={{ id: 's1', role: 'STUDENT' }} onExpire={vi.fn()} />);
    await screen.findByRole('button', { name: /Welcome Party/ });
    await userEvent.click(screen.getAllByRole('button', { name: 'Not interested' })[0]);
    await userEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/is hidden from your feed/)).not.toBeInTheDocument();
  });

  it('drops a hidden event from "For you" too, and brings it back on undo (F19)', async () => {
    api();
    const feed = request.getMockImplementation();
    request.mockImplementation(async (path, options) => path === '/friends' ? { friends: [], requests: [], sent: [], invites: [] } : path === '/me/for-you'
      ? { items: [{ eventId: 'e2', title: 'Futsal Tournament', startsAt: futsal.startsAt, reason: 'Because you like Sports',
        going: 0 }] }
      : feed(path, options));
    render(<Feed token="jwt" user={{ id: 's1', role: 'STUDENT' }} onExpire={vi.fn()} />);
    expect(await screen.findByText('Because you like Sports')).toBeInTheDocument();

    const hideFutsal = screen.getAllByRole('button', { name: 'Not interested' })
      .find(button => button.getAttribute('aria-describedby') === 'title-e2');
    await userEvent.click(hideFutsal);
    expect(await screen.findByText(/is hidden from your feed/)).toBeInTheDocument();
    expect(screen.queryByText('Because you like Sports')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Because you like Sports')).toBeInTheDocument();
  });
});
