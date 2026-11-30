import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EventDetail from './EventDetail.jsx';

const event = {
  id: 'e1', title: 'Welcome Party', description: 'Meet everyone', category: { id: 'c1', name: 'Parties' },
  startsAt: '2026-12-10T20:00:00Z', endsAt: '2026-12-10T23:00:00Z', place: { name: 'Student Union Bar', address: '' },
  price: '0', status: 'PUBLISHED', goingCount: 3, subscribed: false, ended: false
};

function show(changes = {}, props = {}) {
  const handlers = { onBack: vi.fn(), onToggle: vi.fn() };
  render(<EventDetail event={{ ...event, ...changes }} busy={false} error="" {...handlers} {...props} />);
  return handlers;
}

describe('EventDetail', () => {
  it('shows the event and how many are going', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Welcome Party' })).toBeInTheDocument();
    expect(screen.getByText('3 going')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
  });

  it('lets a student who is not going join an open event', async () => {
    const { onToggle } = show();
    const join = screen.getByRole('button', { name: 'I’m going' });
    expect(join).toBeEnabled();
    await userEvent.click(join);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('offers to leave when the student is already going', () => {
    show({ subscribed: true });
    expect(screen.getByRole('button', { name: 'Not going anymore' })).toBeEnabled();
  });

  it('still lets a subscriber leave a cancelled or ended event', () => {
    show({ subscribed: true, status: 'CANCELLED', ended: true });
    expect(screen.getByRole('button', { name: 'Not going anymore' })).toBeEnabled();
  });

  it.each([
    ['cancelled', { status: 'CANCELLED' }],
    ['ended', { ended: true }]
  ])('disables joining an event that is %s', (_, changes) => {
    show(changes);
    expect(screen.getByRole('button', { name: 'I’m going' })).toBeDisabled();
  });

  it('disables the buttons while a request is running', () => {
    show({}, { busy: true });
    expect(screen.getByRole('button', { name: 'I’m going' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '← All events' })).toBeDisabled();
  });

  it('shows an error as an alert', () => {
    show({}, { error: 'You are already subscribed to this event' });
    expect(screen.getByRole('alert')).toHaveTextContent('You are already subscribed to this event');
  });

  it('goes back to the list', async () => {
    const { onBack } = show();
    await userEvent.click(screen.getByRole('button', { name: '← All events' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
