import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import ForYou from './ForYou.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const failure = status => async () => { throw Object.assign(new Error('failed'), { status }); };
const item = n => ({ eventId: 'e' + n, title: 'Event ' + n, startsAt: '2099-12-10T18:00:00Z', categoryName: 'Trips',
  reason: 'Because you like Trips', going: 0 });

describe('For you (F19)', () => {
  beforeEach(() => { request.mockReset(); });

  it('loads with the page and shows each event with its reason', async () => {
    request.mockResolvedValue({ items: [item(1), { ...item(2), reason: '3 students are going' }] });
    const onOpen = vi.fn();
    render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={onOpen} />);

    expect(await screen.findByRole('heading', { name: 'For you' })).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/me/for-you', { token: 'jwt' });
    expect(screen.getByText('Because you like Trips')).toBeInTheDocument();
    expect(screen.getByText('3 students are going')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Event 2' }));
    expect(onOpen).toHaveBeenCalledWith('e2');
  });

  it('shows four first and the rest on request', async () => {
    request.mockResolvedValue({ items: [1, 2, 3, 4, 5, 6].map(item) });
    render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} />);

    await screen.findByRole('button', { name: 'Event 4' });
    expect(screen.queryByRole('button', { name: 'Event 5' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all 6' }));
    expect(screen.getByRole('button', { name: 'Event 6' })).toBeInTheDocument();
  });

  it('drops events the student has just joined, joined the waitlist of, or hidden', async () => {
    request.mockResolvedValue({ items: [1, 2, 3, 4].map(item) });
    const changed = { e1: { id: 'e1', subscribed: true }, e2: { id: 'e2', myStatus: 'WAITLISTED' },
      e3: { id: 'e3', subscribed: false } };
    render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} changed={changed} hiddenIds={['e4']} />);

    expect(await screen.findByRole('button', { name: 'Event 3' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Event [124]/ })).not.toBeInTheDocument();
  });

  it('shows nothing when there is nothing to suggest, or without the hosted API', async () => {
    request.mockResolvedValueOnce({ items: [] });
    const { container, unmount } = render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} />);
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
    expect(container).toBeEmptyDOMElement();
    unmount();

    request.mockImplementationOnce(failure(404));
    render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} />);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('signs out on 401 and explains other errors', async () => {
    request.mockImplementationOnce(failure(401));
    const onExpire = vi.fn();
    const { unmount } = render(<ForYou token="jwt" onExpire={onExpire} onOpen={vi.fn()} />);
    await vi.waitFor(() => expect(onExpire).toHaveBeenCalledOnce());
    unmount();

    request.mockImplementationOnce(failure(500));
    render(<ForYou token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('“For you” isn’t available right now.');
  });
});
