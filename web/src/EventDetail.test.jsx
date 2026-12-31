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
  it('shows a student’s plan with the first name of who posts it', () => {
    show({ kind: 'PLAN', hostName: 'Inês' }, { canManage: true, onEdit: vi.fn(), onCancelEvent: vi.fn() });
    expect(screen.getByText('Plan by Inês')).toBeInTheDocument();
    expect(screen.queryByText('Verified organiser')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit plan' })).toBeInTheDocument();
  });

  it('marks an official event as coming from a verified organiser', () => {
    show({ kind: 'OFFICIAL', hostName: 'Rui', organisationName: null });
    expect(screen.getByText('Organised by Rui')).toBeInTheDocument();
    expect(screen.getByText('Verified organiser')).toBeInTheDocument();
  });

  it('names the friends who are going, while it can still be joined (F9)', () => {
    show({ friendsGoing: ['Ana', 'Ben'] });
    expect(screen.getByText('Ana and Ben are going')).toBeInTheDocument();
    show({ friendsGoing: ['Cleo'], status: 'CANCELLED' });
    expect(screen.queryByText('Cleo is going')).not.toBeInTheDocument();
  });

  it('shows the places left, and a full plan offers the waitlist (F21)', async () => {
    show({ capacity: 4, placesLeft: 1, goingCount: 3 });
    expect(screen.getByText('3/4 going · 1 left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I’m going' })).toBeEnabled();
  });

  it('offers the waitlist when every place is taken', async () => {
    const { onToggle } = show({ capacity: 2, placesLeft: 0, goingCount: 2, waitlistCount: 3, myStatus: 'NONE' });
    expect(screen.getByText('2/2 going · Full')).toBeInTheDocument();
    expect(screen.getByText('3 already waiting.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(onToggle).toHaveBeenCalled();
  });

  it('tells a waiting student their place and lets them leave the waitlist', () => {
    show({ capacity: 2, placesLeft: 0, goingCount: 2, waitlistCount: 2, waitlistPosition: 2, myStatus: 'WAITLISTED' });
    expect(screen.getByRole('status')).toHaveTextContent('You’re number 2 on the waitlist');
    expect(screen.getByRole('button', { name: 'Leave the waitlist' })).toBeEnabled();
  });

  it('shows who is going and the group chat to someone going (F22)', () => {
    show({ subscribed: true, myStatus: 'GOING', participants: [{ firstName: 'Ana', homeCountry: 'ES' }, { firstName: 'Zoe', homeCountry: null }], chatLink: 'https://chat.whatsapp.com/AbC' });
    expect(screen.getByRole('heading', { name: 'Who’s going' })).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('· Spain')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the group chat' })).toHaveAttribute('href', 'https://chat.whatsapp.com/AbC');
  });

  it('tells someone not going that joining shows the group', () => {
    show({ participants: null, chatLink: null });
    expect(screen.queryByRole('heading', { name: 'Who’s going' })).not.toBeInTheDocument();
    expect(screen.getByText('Join to see who’s going and get the group chat link.')).toBeInTheDocument();
  });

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

  it('says clearly when the event has been cancelled', () => {
    show({ status: 'CANCELLED', changedAt: '2026-12-01T10:00:00Z' });
    expect(screen.getByText('This event has been cancelled.')).toBeInTheDocument();
    expect(screen.queryByText(/time or place changed/i)).not.toBeInTheDocument();
  });

  it('says when the time or place changed', () => {
    show({ changedAt: '2026-12-01T10:00:00Z' });
    expect(screen.getByText('The time or place changed')).toBeInTheDocument();
    expect(screen.getByText(/The details below are up to date/)).toBeInTheDocument();
  });

  it('shows no notice for an unchanged event', () => {
    show({ changedAt: null });
    expect(screen.queryByText(/cancelled|changed/)).not.toBeInTheDocument();
  });

  it('shows the organiser’s association and the ticket link', () => {
    show({ organisationName: 'Erasmus Student Network', ticketLink: 'https://tickets.example/party' });
    expect(screen.getByText('Organised by Erasmus Student Network')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy tickets/ })).toHaveAttribute('href', 'https://tickets.example/party');
  });

  it('shows edit and cancel only to the event’s organiser', () => {
    show({}, { canManage: false });
    expect(screen.queryByRole('button', { name: 'Edit event' })).not.toBeInTheDocument();
  });

  it('lets the organiser edit, and cancel after confirming', async () => {
    const onEdit = vi.fn();
    const onCancelEvent = vi.fn();
    show({}, { canManage: true, onEdit, onCancelEvent });

    await userEvent.click(screen.getByRole('button', { name: 'Edit event' }));
    expect(onEdit).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel event' }));
    expect(onCancelEvent).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel the event' }));
    expect(onCancelEvent).toHaveBeenCalledOnce();
  });

  it('offers no changes on a cancelled or ended event', () => {
    show({ status: 'CANCELLED' }, { canManage: true });
    expect(screen.queryByRole('button', { name: 'Edit event' })).not.toBeInTheDocument();
  });

  it('goes back to the list', async () => {
    const { onBack } = show();
    await userEvent.click(screen.getByRole('button', { name: '← All events' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('links the place to a map search', () => {
    show({ place: { name: 'Café Santiago', address: 'Rua de Passos Manuel 226, Porto' } });
    const link = screen.getByRole('link', { name: 'Open in Maps' });
    expect(link).toHaveAttribute('href',
      'https://www.google.com/maps/search/?api=1&query=Caf%C3%A9%20Santiago%2C%20Rua%20de%20Passos%20Manuel%20226%2C%20Porto');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('puts the main button before "Not interested"', () => {
    show({}, { onHide: vi.fn() });
    const buttons = screen.getAllByRole('button').map(button => button.textContent);
    expect(buttons.indexOf('I’m going')).toBeLessThan(buttons.indexOf('Not interested'));
  });

  it('lists the host of a plan first in who’s going', () => {
    show({ kind: 'PLAN', hostName: 'Pierre', subscribed: true, participants: [{ firstName: 'Marta', homeCountry: 'PL' }] });
    const names = screen.getAllByRole('listitem').map(item => item.textContent);
    expect(names).toEqual(['Pierre · host', 'Marta · Poland']);
  });

  it('does not offer the host to join or leave their own plan', () => {
    show({ kind: 'PLAN', hostName: 'Inês', participants: [] }, { canManage: true, onEdit: vi.fn(), onCancelEvent: vi.fn() });
    expect(screen.queryByRole('button', { name: /I’m going|Not going anymore/ })).not.toBeInTheDocument();
    expect(screen.getByText('Inês · host')).toBeInTheDocument();
    expect(screen.getByText('Nobody has joined yet.')).toBeInTheDocument();
  });

  it('lets a host who joined their own plan leave it, to give the place back', () => {
    show({ kind: 'PLAN', hostName: 'Inês', subscribed: true, participants: [] },
      { canManage: true, onEdit: vi.fn(), onCancelEvent: vi.fn() });
    expect(screen.getByRole('button', { name: 'Not going anymore' })).toBeEnabled();
  });
});
