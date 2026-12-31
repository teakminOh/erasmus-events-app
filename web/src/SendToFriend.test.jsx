import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, requestPhoto } from './api.js';
import FriendsGoing from './FriendsGoing.jsx';
import SendToFriend from './SendToFriend.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn() }));

const jonas = { id: 'f1', firstName: 'Jonas', hasPhoto: false, canWrite: true };
const show = (props = {}) => render(<SendToFriend token="jwt" event={{ id: 'e1' }} onExpire={vi.fn()} onChat={vi.fn()} {...props} />);
const posts = () => request.mock.calls.filter(([, options]) => options.method === 'POST');

describe('Send to a friend', () => {
  beforeEach(() => { request.mockReset(); });

  it('sends the event to a chat with one tap, and only to people who can be written to', async () => {
    request.mockImplementation(async path => (path === '/chats'
      ? { items: [jonas, { ...jonas, id: 'f2', firstName: 'Ben', canWrite: false }] } : {}));
    const onChat = vi.fn();
    show({ onChat });
    expect(request).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Send to a friend' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send to Jonas' }));
    expect(screen.queryByText('Ben')).not.toBeInTheDocument();
    expect(posts()).toEqual([['/chats/f1/messages', { method: 'POST', token: 'jwt',
      data: { id: expect.any(String), text: null, eventId: 'e1' } }]]);
    expect(await screen.findByText('Sent')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open your chat with Jonas' }));
    expect(onChat).toHaveBeenCalledWith('f1');
  });

  it('tries again with the same id, so it never arrives twice', async () => {
    let fail = true;
    request.mockImplementation(async path => {
      if (path === '/chats') return { items: [jonas] };
      if (fail) throw new TypeError('Failed to fetch');
      return {};
    });
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Send to a friend' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send to Jonas' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Send to Jonas' }));
    expect(await screen.findByText('Sent')).toBeInTheDocument();
    expect(posts()[1][1].data.id).toBe(posts()[0][1].data.id);
  });

  it('says what to do without friends, and signs out when the session ended', async () => {
    request.mockResolvedValue({ items: [] });
    const { unmount } = show();
    await userEvent.click(screen.getByRole('button', { name: 'Send to a friend' }));
    expect(await screen.findByText(/once you’re friends/)).toBeInTheDocument();
    unmount();
    request.mockRejectedValue(Object.assign(new Error(), { status: 401 }));
    const onExpire = vi.fn();
    show({ onExpire });
    await userEvent.click(screen.getByRole('button', { name: 'Send to a friend' }));
    expect(onExpire).toHaveBeenCalled();
  });
});

describe('the faces of friends going (F9)', () => {
  const friends = ['Ana', 'Ben', 'Cleo', 'Daan'].map(firstName => ({ id: firstName, firstName, hasPhoto: firstName !== 'Ben' }));
  const event = { friendsGoing: friends.map(friend => friend.firstName), friends };

  it('shows up to three, and loads each photo once for the whole page and account', async () => {
    let made = 0;
    URL.createObjectURL = vi.fn(() => 'blob:' + ++made);
    URL.revokeObjectURL = vi.fn();
    requestPhoto.mockReset().mockResolvedValue(new Blob(['x']));
    const { container, rerender } = render(<><FriendsGoing token="a" event={event} /><FriendsGoing token="a" event={event} /></>);
    await vi.waitFor(() => expect(container.querySelectorAll('.faces img')).toHaveLength(4));
    expect(container.querySelectorAll('.faces .avatar')).toHaveLength(6);
    expect(requestPhoto.mock.calls).toEqual([['Ana', 'a'], ['Cleo', 'a']]);
    // Another account starts again, and what the last one saw is dropped.
    rerender(<FriendsGoing token="b" event={event} />);
    await vi.waitFor(() => expect(requestPhoto).toHaveBeenCalledTimes(4));
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2));
  });

  it('still names them when the API doesn’t send faces yet', () => {
    const { container } = render(<FriendsGoing token="a" event={{ friendsGoing: ['Ana'] }} />);
    expect(container).toHaveTextContent('Ana is going');
    expect(container.querySelector('.faces')).toBeNull();
  });
});
