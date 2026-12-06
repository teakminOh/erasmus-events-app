import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import MeetPeople, { openPlans } from './MeetPeople.jsx';
import { fromQuickPlan, QUICK_PLANS } from './quickPlans.js';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const plan = (id, extra = {}) => ({ id, title: 'Plan ' + id, kind: 'PLAN', organiserId: 'host', hostName: 'Ana',
  startsAt: '2099-12-10T18:00:00Z', goingCount: 1, capacity: 4, placesLeft: 3, subscribed: false, myStatus: 'NONE',
  ...extra });

describe('Meet people this week (F25)', () => {
  beforeEach(() => request.mockReset());

  it('offers only plans by others that still have places', () => {
    const items = [plan('a'), plan('full', { placesLeft: 0 }), plan('mine', { organiserId: 'me' }),
      plan('going', { subscribed: true }), plan('official', { kind: 'OFFICIAL' }), plan('open', { placesLeft: null })];
    expect(openPlans(items, 'me').map(item => item.id)).toEqual(['a', 'open']);
  });

  it('joins a plan with one tap and opens it', async () => {
    const onJoined = vi.fn();
    request.mockImplementation(async (path, options = {}) => options.method === 'PUT'
      ? plan('a', { subscribed: true, participants: [] }) : { items: [plan('a')], nextCursor: null });
    render(<MeetPeople token="jwt" user={{ id: 'me' }} onExpire={vi.fn()} onOpen={vi.fn()} onJoined={onJoined}
      onQuickPlan={vi.fn()} />);

    expect(request.mock.calls[0][0]).toMatch(/^\/events\?kind=PLAN&limit=20&to=/);
    await userEvent.click(await screen.findByRole('button', { name: 'I’m in: Plan a' }));
    expect(request).toHaveBeenCalledWith('/events/a/subscription', { method: 'PUT', token: 'jwt' });
    expect(onJoined).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', subscribed: true }));
    expect(screen.queryByText('Plan a')).not.toBeInTheDocument();
  });

  it('invites the student to post the first plan when there are none', async () => {
    const onQuickPlan = vi.fn();
    request.mockResolvedValue({ items: [], nextCursor: null });
    render(<MeetPeople token="jwt" user={{ id: 'me' }} onExpire={vi.fn()} onOpen={vi.fn()} onJoined={vi.fn()}
      onQuickPlan={onQuickPlan} />);

    expect(await screen.findByText(/No plans yet this week/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Coffee or a drink/ }));
    expect(onQuickPlan).toHaveBeenCalledWith(QUICK_PLANS[0]);
    expect(screen.queryByRole('button', { name: 'See all plans' })).not.toBeInTheDocument();
  });

  it('leads to all plans when there are some', async () => {
    const onSeeAll = vi.fn();
    request.mockResolvedValue({ items: [plan('a')], nextCursor: null });
    render(<MeetPeople token="jwt" user={{ id: 'me' }} onExpire={vi.fn()} onOpen={vi.fn()} onJoined={vi.fn()}
      onQuickPlan={vi.fn()} onSeeAll={onSeeAll} />);
    await userEvent.click(await screen.findByRole('button', { name: 'See all plans' }));
    expect(onSeeAll).toHaveBeenCalled();
  });

  it('drops a plan the student joined on its own page', async () => {
    request.mockResolvedValue({ items: [plan('a'), plan('b')], nextCursor: null });
    const props = { token: 'jwt', user: { id: 'me' }, onExpire: vi.fn(), onOpen: vi.fn(), onJoined: vi.fn(),
      onQuickPlan: vi.fn() };
    const { rerender } = render(<MeetPeople {...props} />);
    expect(await screen.findByText('Plan a')).toBeInTheDocument();

    rerender(<MeetPeople {...props} changed={{ a: plan('a', { subscribed: true }) }} />);
    expect(screen.queryByText('Plan a')).not.toBeInTheDocument();
    expect(screen.getByText('Plan b')).toBeInTheDocument();
  });
});

describe('quick plans', () => {
  // Friday 4 December 2026, 10:10 local time.
  const friday = new Date(2026, 11, 4, 10, 10);
  const values = key => fromQuickPlan(QUICK_PLANS.find(plan => plan.key === key), friday);

  it('starts a coffee two hours from now, on the half hour, with four places', () => {
    const coffee = values('coffee');
    expect(new Date(coffee.startsAt)).toEqual(new Date(2026, 11, 4, 12, 30));
    expect(new Date(coffee.endsAt)).toEqual(new Date(2026, 11, 4, 14, 30));
    expect(coffee.capacity).toBe(4);
    expect(coffee.category.id).toBe('6a0c1f2e-0001-4c5e-9b1a-000000000004');
  });

  it('puts a hike on the coming Saturday, and on a Saturday the next one', () => {
    expect(new Date(values('hike').startsAt)).toEqual(new Date(2026, 11, 5, 9, 0));
    const saturday = fromQuickPlan(QUICK_PLANS.find(plan => plan.key === 'hike'), new Date(2026, 11, 5, 8, 0));
    expect(new Date(saturday.startsAt)).toEqual(new Date(2026, 11, 12, 9, 0));
  });
});
