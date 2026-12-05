import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import SurpriseMe from './SurpriseMe.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const failure = status => async () => { throw Object.assign(new Error('failed'), { status }); };
const pick = (eventId, fallback) => ({ eventId, title: 'Event ' + eventId, startsAt: '2099-12-10T18:00:00Z',
  reason: 'You haven’t tried a hike yet.', fallback });

function show(props = {}) {
  render(<SurpriseMe token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} {...props} />);
  return userEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
}

describe('Surprise me (AI1)', () => {


  it('loads only when asked and labels AI and rule-based picks', async () => {
    request.mockClear();
    request.mockResolvedValue({ items: [pick('a', false), pick('b', true)] });
    render(<SurpriseMe token="jwt" onExpire={vi.fn()} onOpen={vi.fn()} />);
    expect(request).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    expect(request).toHaveBeenCalledWith('/me/surprise-me', { token: 'jwt' });
    expect(await screen.findByText('AI suggestion: may not be perfect')).toBeInTheDocument();
    expect(screen.getByText('Picked by simple rules')).toBeInTheDocument();
    expect(screen.getAllByText('You haven’t tried a hike yet.')).toHaveLength(2);
  });

  it('opens a picked event', async () => {
    const onOpen = vi.fn();
    request.mockResolvedValue({ items: [pick('a', false)] });
    await show({ onOpen });
    await userEvent.click(await screen.findByRole('button', { name: 'Event a' }));
    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('explains when there are no picks yet, also when the API has no Surprise me', async () => {
    request.mockImplementation(failure(404));
    await show();
    expect(await screen.findByText('No surprises yet. Picks are refreshed every few hours.')).toBeInTheDocument();
  });

  it('shows an error when the picks can’t be loaded', async () => {
    request.mockImplementation(failure(503));
    await show();
    expect(await screen.findByRole('alert')).toHaveTextContent('Surprise me isn’t available right now.');
  });

  it('signs out when the session expired', async () => {
    const onExpire = vi.fn();
    request.mockImplementation(failure(401));
    await show({ onExpire });
    expect(onExpire).toHaveBeenCalled();
  });
});
