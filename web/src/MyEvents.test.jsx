import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import MyEvents from './MyEvents.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn() }));

const event = (id, more) => ({ id, title: 'Event ' + id, kind: 'OFFICIAL', organiserId: 'someone', status: 'PUBLISHED',
  category: { id: 'c1', name: 'Trips' }, startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z',
  place: { name: 'Bar' }, price: 0, goingCount: 2, subscribed: false, myStatus: 'NONE', ...more });
const show = props => render(<MyEvents token="jwt" userId="me" active onOpen={vi.fn()} onFind={vi.fn()} onExpire={vi.fn()} {...props} />);

describe('My events (F30)', () => {
  beforeEach(() => { request.mockReset(); });

  it('says why each event is in the list, and opens it', async () => {
    request.mockResolvedValue({ items: [event('1', { subscribed: true }), event('2', { myStatus: 'WAITLISTED' }),
      event('3', { kind: 'PLAN', organiserId: 'me', hostName: 'Ana' })] });
    const onOpen = vi.fn();
    show({ onOpen });

    const cards = await screen.findAllByRole('listitem');
    expect(within(cards[0]).getByText('You’re going')).toBeInTheDocument();
    expect(within(cards[0]).queryByText('Your event')).not.toBeInTheDocument();
    expect(within(cards[1]).getByText('On the waitlist')).toBeInTheDocument();
    expect(within(cards[2]).getByText('Your plan')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/events?mine=true&limit=100', expect.objectContaining({ token: 'jwt' }));
    await userEvent.click(within(cards[1]).getByRole('button'));
    expect(onOpen).toHaveBeenCalledWith('2');
  });

  it('marks a cancelled event instead of saying that the student is going', async () => {
    request.mockResolvedValue({ items: [event('1', { subscribed: true, myStatus: 'GOING', status: 'CANCELLED' })] });
    show();
    const card = await screen.findByRole('listitem');
    expect(within(card).getByText('Cancelled')).toBeInTheDocument();
    expect(card).not.toHaveTextContent('going');
  });

  it('loads only on the screen, and again each time it comes back', async () => {
    request.mockResolvedValueOnce({ items: [event('1', { subscribed: true })] }).mockResolvedValueOnce({ items: [] });
    const props = { token: 'jwt', userId: 'me', onOpen: vi.fn(), onFind: vi.fn(), onExpire: vi.fn() };
    const { rerender } = render(<MyEvents {...props} active={false} />);
    expect(request).not.toHaveBeenCalled();
    rerender(<MyEvents {...props} active />);
    expect(await screen.findByText('Event 1')).toBeInTheDocument();
    rerender(<MyEvents {...props} active={false} />);
    rerender(<MyEvents {...props} active />);
    await waitFor(() => expect(screen.queryByText('Event 1')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'Find something to do' }));
    expect(props.onFind).toHaveBeenCalled();
  });

  it('can try again after an error, and signs out on 401', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error('down'), { status: 500 }))
      .mockRejectedValueOnce(Object.assign(new Error('expired'), { status: 401 }));
    const onExpire = vi.fn();
    show({ onExpire });
    expect(await screen.findByRole('alert')).toHaveTextContent('Your events could not be loaded.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(onExpire).toHaveBeenCalledOnce());
  });
});
