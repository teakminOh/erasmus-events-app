import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Feed from './Feed.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

const event = (id, title, more) => ({ id, title, description: '', category: { id: 'c1', name: 'Parties' }, kind: 'OFFICIAL',
  startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z', place: { name: 'Bar', address: '' }, price: '0',
  status: 'PUBLISHED', goingCount: 0, subscribed: false, myStatus: 'NONE', organiserId: 'o1', ...more });
let events;
const show = (user = { id: 'me', role: 'STUDENT' }) => render(<Feed token="jwt" user={user} onExpire={vi.fn()} />);
const title = name => screen.findByRole('heading', { level: 1, name });
const tab = name => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name });
const goBack = () => act(async () => {
  const travelled = new Promise(resolve => { addEventListener('popstate', resolve, { once: true }); });
  history.back();
  await travelled;
});

describe('Pages over the feed: events and forms', () => {
  beforeEach(() => {
    history.pushState(null, '', '/');
    events = [event('e1', 'Welcome Party'), event('e2', 'Futsal Tournament')];
    request.mockReset().mockImplementation(async (path, { method, data } = {}) => {
      if (path === '/categories') return [{ id: 'c1', name: 'Parties', approved: true }];
      if (path === '/friends') return { friends: [], requests: [], sent: [] };
      if (path === '/events' && method === 'POST') {
        events.push(event('new', data.title, { organiserId: 'me' }));
        return events.at(-1);
      }
      const [, id, action] = path.match(/^\/events\/(\w+)(?:\/(\w+))?$/) ?? [];
      const found = events.find(item => item.id === id);
      if (action === 'subscription') Object.assign(found, { subscribed: method === 'PUT', goingCount: method === 'PUT' ? 1 : 0 });
      if (action === 'hidden') return { hidden: method === 'PUT' };
      if (found && method === 'PATCH') Object.assign(found, { title: data.title });
      if (id) return { ...found };
      return { items: path.startsWith('/events') && !path.includes('kind=PLAN') ? events.map(item => ({ ...item })) : [], nextCursor: null };
    });
  });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('shows "Send to a friend" and the report link once, however often the student joins and leaves', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    for (let i = 0; i < 2; i++) {
      await userEvent.click(await screen.findByRole('button', { name: 'I’m going' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Not going anymore' }));
    }
    await screen.findByRole('button', { name: 'I’m going' });
    expect(screen.getAllByRole('button', { name: 'Send to a friend' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Report this event' })).toHaveLength(1);
  });

  it('goes back with the browser from an event to the screen it was opened from', async () => {
    show();
    await userEvent.click(tab('My events'));
    await userEvent.click(await screen.findByRole('button', { name: /Futsal/ }));
    await title('Futsal Tournament');
    await goBack();
    expect(await title('My events')).toBeInTheDocument();
    expect(location.search).toBe('?tab=mine');
    await goBack();
    expect(await title('Plans and events')).toBeInTheDocument();
  });

  it('takes the event out of the history when it is closed with its own button', async () => {
    show();
    await userEvent.click(tab('My events'));
    await userEvent.click(await screen.findByRole('button', { name: /Futsal/ }));
    await userEvent.click(await screen.findByRole('button', { name: '← My events' }));
    expect(await title('My events')).toBeInTheDocument();
    await waitFor(() => expect(history.state).toBeNull());
    await goBack();
    expect(await title('Plans and events')).toBeInTheDocument();
  });

  it('opens the event again when the student goes back to it from another screen', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    await title('Welcome Party');
    await userEvent.click(tab('My events'));
    await title('My events');
    await goBack();
    expect(await title('Welcome Party')).toBeInTheDocument();
  });

  it('goes back from the edit form to the event, and from a new event to the feed instead of its form', async () => {
    show({ id: 'o1', role: 'ORGANISER' });
    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Edit event' }));
    await title('Edit event');
    await goBack();
    expect(await title('Welcome Party')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit event' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
    expect(await title('Welcome Party')).toBeInTheDocument();
    await waitFor(() => expect(history.state).toEqual({ event: 'e1' }));
    await goBack();
    await title('Plans and events');

    await userEvent.click(screen.getByRole('button', { name: 'New event' }));
    await title('New event');
    expect(history.state).toEqual({ form: 'create' });
    await goBack();
    expect(await title('Plans and events')).toBeInTheDocument();
  });

  it('returns to an event from an emailed link after its edit form, and closes it without leaving the site', async () => {
    history.replaceState(null, '', '/?event=e1');
    show({ id: 'o1', role: 'ORGANISER' });
    for (const button of ['Save changes', 'Back']) {
      await userEvent.click(await screen.findByRole('button', { name: 'Edit event' }));
      await title('Edit event');
      await userEvent.click(screen.getByRole('button', { name: button }));
      await waitFor(() => expect(history.state).toEqual({ event: 'e1', linked: true }));
      expect(await title('Welcome Party')).toBeInTheDocument();
    }
    const back = vi.spyOn(history, 'back');
    await userEvent.click(screen.getByRole('button', { name: '← All events' }));
    expect(await title('Plans and events')).toBeInTheDocument();
    expect(back).not.toHaveBeenCalled();
    expect(history.state).toBeNull();
    back.mockRestore();
  });

  it('promises no place on the waitlist of a cancelled event', async () => {
    Object.assign(events[0], { status: 'CANCELLED', myStatus: 'WAITLISTED', waitlistPosition: 1, capacity: 1, placesLeft: 0 });
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Welcome Party.*Cancelled/ }));
    await title('Welcome Party');
    expect(screen.queryByText(/on the waitlist/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave the waitlist' })).toBeEnabled();
  });

  it('tells on every screen that an event was hidden, with "Undo"', async () => {
    show();
    await userEvent.click(tab('My events'));
    await userEvent.click(await screen.findByRole('button', { name: /Futsal/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Not interested' }));
    expect(await title('My events')).toBeInTheDocument();
    expect(await screen.findByText(/is hidden from your feed/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('/events/e2/hidden', expect.objectContaining({ method: 'DELETE' })));
  });

  it('doesn’t offer to hide the student’s own event', async () => {
    events[0].organiserId = 'me';
    show();
    expect(await screen.findByRole('button', { name: /Welcome Party.*Your event/ })).toBeInTheDocument();
    const [hide, ...others] = screen.getAllByRole('button', { name: 'Not interested' });
    expect(hide).toHaveAccessibleDescription('Futsal Tournament');
    expect(others).toHaveLength(0);
  });

  it('moves the focus to an opened event and back to its card', async () => {
    show();
    (await screen.findByRole('button', { name: /Futsal/ })).focus();
    await userEvent.keyboard('{Enter}');
    expect(await title('Futsal Tournament')).toHaveFocus();
    screen.getByRole('button', { name: '← All events' }).focus();
    await userEvent.keyboard('{Enter}');
    await title('Plans and events');
    expect(screen.getByRole('button', { name: /Futsal/ })).toHaveFocus();
    // A tab that was pressed keeps the focus.
    await userEvent.click(screen.getByRole('button', { name: /Futsal/ }));
    await title('Futsal Tournament');
    await userEvent.click(tab('My events'));
    expect(tab('My events')).toHaveFocus();
  });
});
