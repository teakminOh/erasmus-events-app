import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Social from './Social.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));
vi.mock('./People.jsx', () => ({ default: () => null }));

const emre = { id: 'p1', firstName: 'Emre', homeCountry: 'TR', languages: ['tr'], hasPhoto: false, message: 'Coffee?', quote: { prompt: 'GOAL', answer: 'drink less coffee' },
  event: { id: 'e1', title: 'Hike', startsAt: '2099-01-02T10:00:00Z' } };
const jonas = { id: 'p2', firstName: 'Jonas', homeCountry: null, languages: [], hasPhoto: false, instagram: 'jonas.demo',
  whatsapp: '+447700900602' };
const NONE = { friends: [], requests: [], sent: [] };
let state;
const show = (props = {}) => render(<Social token="jwt" user={{ id: 'me' }} onProfile={vi.fn()} onExpire={vi.fn()}
  onReport={vi.fn()} onOpen={vi.fn()} onMessage={vi.fn()} {...props} />);

describe('Friends, requests and invites (F8, F27)', () => {
  beforeEach(() => {
    state = NONE;
    request.mockReset().mockImplementation(async (path, options) => {
      if (path === '/friends') return state;
      if (options?.method === 'POST' || options?.method === 'DELETE') return null;
      throw new Error('Unexpected request ' + path);
    });
  });

  it('shows a request with its message and invite, and accepting makes a friend', async () => {
    state = { ...NONE, requests: [emre] };
    const onOpen = vi.fn();
    const onMessage = vi.fn();
    show({ onOpen, onMessage });
    const inbox = await screen.findByRole('region', { name: 'Waiting for you' });
    expect(inbox).toHaveTextContent('“Coffee?”');
    expect(inbox).toHaveTextContent('My goal this semester… drink less coffee');
    await userEvent.click(within(inbox).getByRole('button', { name: /Invites you to Hike/ }));
    expect(onOpen).toHaveBeenCalledWith('e1');
    state = { ...NONE, friends: [{ ...jonas, id: 'p1', firstName: 'Emre' }] };
    await userEvent.click(within(inbox).getByRole('button', { name: 'Accept Emre' }));
    expect(request).toHaveBeenCalledWith('/friends/requests/p1/accept', { method: 'POST', token: 'jwt' });
    expect(await screen.findByRole('region', { name: 'Your friends' })).toHaveTextContent('Emre');
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Write to Emre' }));
    expect(onMessage).toHaveBeenCalledWith('p1');
  });

  it('drops the news about a new friend once they no longer are one', async () => {
    state = { ...NONE, requests: [emre] };
    const props = { token: 'jwt', user: { id: 'me' }, onProfile: vi.fn(), onExpire: vi.fn(), onReport: vi.fn(),
      onOpen: vi.fn(), onMessage: vi.fn() };
    const { rerender } = render(<Social {...props} active />);
    const accept = await screen.findByRole('button', { name: 'Accept Emre' });
    state = { ...NONE, friends: [emre] };
    await userEvent.click(accept);
    expect(await screen.findByText('You and Emre are friends now.')).toBeInTheDocument();

    // The student reports them in the chat and comes back to this screen.
    rerender(<Social {...props} active={false} />);
    state = NONE;
    rerender(<Social {...props} active />);
    await waitFor(() => expect(screen.queryByText('You and Emre are friends now.')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Write to Emre' })).not.toBeInTheDocument();
  });

  it('opens the chat with a friend, and says who has not answered yet', async () => {
    state = { ...NONE, friends: [jonas], sent: [{ id: 'p3', firstName: 'Zofia', hasPhoto: false }] };
    const onMessage = vi.fn();
    show({ onMessage });
    await userEvent.click(await screen.findByRole('button', { name: 'Message Jonas' }));
    expect(onMessage).toHaveBeenCalledWith('p2');
    expect(screen.getByText('Waiting for an answer: Zofia')).toBeInTheDocument();
  });

  it('asks before removing a friend', async () => {
    state = { ...NONE, friends: [jonas] };
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Jonas' }));
    expect(request).not.toHaveBeenCalledWith('/friends/p2', expect.anything());
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));
    expect(request).toHaveBeenCalledWith('/friends/p2', { method: 'DELETE', token: 'jwt' });
  });

  it('tells the feed when a friend is won or lost, and only then (F9)', async () => {
    const onFriends = vi.fn();
    state = { ...NONE, requests: [emre] };
    show({ onFriends });
    expect(await screen.findByText('Friends can write to each other and see which events the other is going to.')).toBeInTheDocument();
    dispatchEvent(new Event('focus'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(onFriends).not.toHaveBeenCalled();
    state = { ...NONE, friends: [jonas] };
    await userEvent.click(screen.getByRole('button', { name: 'Accept Emre' }));
    await waitFor(() => expect(onFriends).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('You see which events they’re going to, and they see yours.')).toBeInTheDocument();
    state = NONE;
    dispatchEvent(new Event('focus'));
    await waitFor(() => expect(onFriends).toHaveBeenCalledTimes(2));
  });

  it('fills in the message when a request is reported', async () => {
    state = { ...NONE, requests: [emre] };
    const onReport = vi.fn(async () => ({}));
    show({ onReport });
    await userEvent.click(await screen.findByRole('button', { name: 'Report Emre' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(onReport).toHaveBeenCalledWith({ userId: 'p1', reason: 'FAKE', details: 'Their message: “Coffee?”' });
  });

  it('confirms a report about the only friend', async () => {
    state = { ...NONE, friends: [jonas] };
    show({ onReport: vi.fn(async () => { state = NONE; return {}; }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Report Jonas' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove Jonas' })).not.toBeInTheDocument());
    expect(screen.getByText(/Thanks for telling us/)).toBeInTheDocument();
  });

  it('drops an invite to an event the student hides', async () => {
    state = { ...NONE, requests: [emre] };
    show({ hiddenIds: ['e1'] });
    await screen.findByRole('region', { name: 'Waiting for you' });
    expect(screen.queryByText(/Invites you to Hike/)).not.toBeInTheDocument();
  });

  it('clears a loading error once the friends load', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error(), { status: 503 }));
    show();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('shows no error when the API doesn’t have friends', async () => {
    request.mockRejectedValue(Object.assign(new Error(), { status: 404 }));
    show();
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('tells the tab how many requests wait', async () => {
    state = { ...NONE, requests: [emre, { ...emre, id: 'p4', firstName: 'Ana' }] };
    const onWaiting = vi.fn();
    show({ onWaiting });
    await waitFor(() => expect(onWaiting).toHaveBeenLastCalledWith(2));
    state = { ...NONE, requests: [{ ...emre, id: 'p4', firstName: 'Ana' }] };
    await userEvent.click(screen.getByRole('button', { name: 'Decline Emre' }));
    await waitFor(() => expect(onWaiting).toHaveBeenLastCalledWith(1));
  });
});
