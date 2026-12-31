import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import { preview, suggestions, withNewest } from './chat.js';
import Messages from './Messages.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

const minutesAgo = minutes => new Date(Date.now() - minutes * 60_000).toISOString();
const jonas = { id: 'p2', firstName: 'Jonas', hasPhoto: false, canWrite: true, instagram: 'jonas.demo', whatsapp: '+447700900602',
  sharedInterests: ['Hike & nature'], last: { text: 'Up for a hike?', sharesEvent: false, mine: false, sentAt: minutesAgo(5) },
  unread: 1, yourTurn: true };
const hello = { id: 'm1', mine: false, text: 'Up for a hike?', event: null, eventGone: false, sentAt: minutesAgo(5) };
const futsal = { id: 'e2', title: 'Futsal', startsAt: new Date(Date.now() + 86_400_000).toISOString() };
let chats;
let page;
let onSend;
const show = (props = {}) => render(<Messages token="jwt" userId="me" active openId="p2" version={0} onChat={vi.fn()} onOpen={vi.fn()}
  onExpire={vi.fn()} onReport={vi.fn()} onUnread={vi.fn()} onFindPeople={vi.fn()} {...props} />);
const sends = () => request.mock.calls.filter(([path, options]) => path === '/chats/p2/messages' && options.method === 'POST');

describe('Messages (F28)', () => {
  beforeEach(() => {
    chats = [jonas];
    page = { canWrite: true, items: [hello], more: false };
    onSend = async data => { page = { ...page, items: [...page.items, { ...data, mine: true, event: null, eventGone: false, sentAt: minutesAgo(0) }] }; };
    request.mockReset().mockImplementation(async (path, options) => {
      if (path === '/chats') return { items: chats };
      if (path === '/chats/p2/messages' && options.method === 'POST') return onSend(options.data);
      if (path === '/chats/p2/messages') return page;
      if (path === '/chats/p2/read') return null;
      if (path === '/events?limit=50') return { items: [futsal] };
      throw new Error('Unexpected request ' + path);
    });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); sessionStorage.clear(); });

  it('keeps a message that could not be sent because the login ended, for the same student only', async () => {
    onSend = async () => { throw Object.assign(new Error('Sign in again.'), { status: 401 }); };
    const onExpire = vi.fn();
    const first = show({ onExpire });
    await userEvent.type(await screen.findByRole('textbox'), 'See you at eight?{Enter}');
    await waitFor(() => expect(onExpire).toHaveBeenCalled());
    first.unmount();
    const draft = sessionStorage.getItem('events-draft');

    const other = show({ userId: 'someone-else' });
    expect(await screen.findByRole('textbox')).toHaveValue('');
    other.unmount();

    sessionStorage.setItem('events-draft', draft);
    show();
    expect(await screen.findByRole('textbox')).toHaveValue('See you at eight?');
    expect(sessionStorage).toHaveLength(0);
  });

  it('lists the friends, whose turn it is and how many chats have new messages', async () => {
    chats = [{ ...jonas, unread: 0 }, { ...jonas, id: 'p3', firstName: 'Zofia', unread: 2 },
      { ...jonas, id: 'p4', firstName: 'Luca', last: null, unread: 0, yourTurn: false }];
    const onUnread = vi.fn();
    const onChat = vi.fn();
    show({ openId: null, onUnread, onChat });
    expect(await screen.findByRole('button', { name: /Jonas/ })).toHaveTextContent('Your turn');
    expect(screen.getByRole('button', { name: /Zofia/ })).toHaveTextContent('2 new');
    expect(screen.getByRole('button', { name: /Luca/ })).toHaveTextContent('Write the first message.');
    await waitFor(() => expect(onUnread).toHaveBeenLastCalledWith(1));
    await userEvent.click(screen.getByRole('button', { name: /Zofia/ }));
    expect(onChat).toHaveBeenCalledWith('p3');
  });

  it('shows a chat, marks it as read, and sends with Enter', async () => {
    show();
    const log = await screen.findByRole('log', { name: 'Messages with Jonas' });
    expect(await within(log).findByText('Up for a hike?')).toBeInTheDocument();
    expect(within(log).getByText('Today')).toBeInTheDocument();
    await waitFor(() => expect(request).toHaveBeenCalledWith('/chats/p2/read', { method: 'POST', token: 'jwt', data: { messageId: 'm1' } }));
    expect(screen.getByRole('link', { name: 'Write to Jonas on WhatsApp' })).toHaveAttribute('href', 'https://wa.me/447700900602');
    const input = screen.getByRole('textbox', { name: 'Message to Jonas' });
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(input, 'Yes!{Shift>}{Enter}{/Shift}Sunday?{Enter}');
    expect(sends()).toHaveLength(1);
    expect(sends()[0][1].data).toMatchObject({ text: 'Yes!\nSunday?', eventId: null });
    expect(input).toHaveValue('');
    expect(await within(log).findAllByText(/Sunday\?/)).toHaveLength(1);
  });

  it('keeps a message that could not be sent, and sends the same one again', async () => {
    const works = onSend;
    onSend = async () => { throw new Error('Failed to fetch'); };
    show();
    await userEvent.type(await screen.findByRole('textbox', { name: 'Message to Jonas' }), 'Hello{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not sent. Check your connection.');
    onSend = works;
    await userEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(sends()).toHaveLength(2);
    expect(sends()[0][1].data.id).toBe(sends()[1][1].data.id);
    expect(screen.getAllByText('Hello')).toHaveLength(1);
  });

  it('shares an event, and shows shared events as cards', async () => {
    page = { ...page, items: [{ ...hello, text: null, event: futsal, quote: { prompt: 'TEACH_ME', answer: 'futsal' } }, { ...hello, id: 'm2', text: 'And this?', eventGone: true }] };
    const onOpen = vi.fn();
    show({ onOpen });
    await userEvent.click(await screen.findByRole('button', { name: 'See Futsal' }));
    expect(onOpen).toHaveBeenCalledWith('e2');
    expect(screen.getByText('Teach me… futsal')).toBeInTheDocument();
    expect(screen.getByText('This event is over or no longer available.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Share an event' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Share an event' }), 'e2');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sends()[0][1].data).toMatchObject({ text: null, eventId: 'e2' });
  });

  it('offers ideas in an empty chat, which fill in the message but don’t send it', async () => {
    chats = [{ ...jonas, last: null, unread: 0, yourTurn: false }];
    page = { canWrite: true, items: [], more: false };
    show();
    const ideas = await screen.findByRole('group', { name: 'Ideas for a message' });
    await userEvent.click(await within(ideas).findByRole('button', { name: 'Want to go to Futsal together?' }));
    expect(screen.getByRole('textbox', { name: 'Message to Jonas' })).toHaveValue('Want to go to Futsal together?');
    expect(sends()).toHaveLength(0);
    expect(screen.queryByRole('group', { name: 'Ideas for a message' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sends()[0][1].data).toMatchObject({ eventId: 'e2' });
  });

  it('can only be read once the friend is gone', async () => {
    chats = [{ ...jonas, canWrite: false, yourTurn: false }];
    page = { ...page, canWrite: false };
    show();
    expect(await screen.findByText(/no longer friends, so you can read this chat but not/)).toBeInTheDocument();
    expect(await screen.findByText('Up for a hike?', { selector: '.bubble p' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Report Jonas' })).toBeInTheDocument();
  });

  it('thanks for a report, also once the chat is closed', async () => {
    const onReport = vi.fn(async () => { chats = []; return {}; });
    show({ onReport });
    await userEvent.click(await screen.findByRole('button', { name: 'Report Jonas' }));
    expect(screen.getByText(/Moderators can’t read your chats/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(screen.queryByRole('log')).not.toBeInTheDocument());
    expect(screen.getByText(/Thanks for telling us/)).toBeInTheDocument();
  });

  it('asks for new messages only while the chat is on the screen', async () => {
    vi.useFakeTimers();
    const count = path => request.mock.calls.filter(([asked]) => asked === path).length;
    const { rerender } = show();
    await act(() => vi.advanceTimersByTimeAsync(100));
    const before = count('/chats/p2/messages');
    page = { ...page, items: [...page.items, { ...hello, id: 'm2', text: 'Are you there?' }] };
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(count('/chats/p2/messages')).toBe(before + 1);
    expect(screen.getByText('Are you there?')).toBeInTheDocument();
    rerender(<Messages token="jwt" active={false} openId="p2" version={0} onUnread={vi.fn()} />);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(count('/chats/p2/messages')).toBe(before + 1);
    const lists = count('/chats');
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(count('/chats')).toBeGreaterThan(lists);
  });
});

describe('chat rules', () => {
  const m = id => ({ id });
  it('puts new messages after the older ones, and starts over after a gap', () => {
    const previous = { items: [m(1), m(2), m(3)], more: true };
    expect(withNewest(previous, { items: [m(2), m(3), m(4)], more: true, canWrite: true }))
      .toEqual({ items: [m(1), m(2), m(3), m(4)], more: true, canWrite: true });
    expect(withNewest(previous, { items: [m(8), m(9)], more: true }).items).toEqual([m(8), m(9)]);
    expect(withNewest(previous, { items: [], more: false }).items).toEqual([]);
  });

  it('gives ideas only when it has been quiet, with a soon event attached', () => {
    const now = Date.now();
    const event = { id: 'e', title: 'Hike', startsAt: new Date(now + 86_400_000).toISOString() };
    expect(suggestions({ last: { sentAt: new Date(now - 3_600_000).toISOString() } }, [event], now)).toEqual([]);
    const ideas = suggestions({ sharedInterests: ['Food & drinks'], last: { sentAt: new Date(now - 4 * 86_400_000).toISOString() } }, [event], now);
    expect(ideas).toHaveLength(3);
    expect(ideas[0].text).toBe('We both like food & drinks. Want to plan something together?');
    expect(ideas[1].event).toBe(event);
    const prompts = [{ prompt: 'FOOD', answer: 'tortilla' }];
    expect(suggestions({ prompts }, [], now)[0].text).toBe('“Best food from home… tortilla” That sounds delicious. Where can I try it here?');
    expect(suggestions({}, [{ ...event, startsAt: new Date(now + 60 * 86_400_000).toISOString() }], now).some(idea => idea.event)).toBe(false);
  });

  it('sums up a chat in one line', () => {
    expect(preview({ last: { text: 'Hi', mine: true } })).toBe('You: Hi');
    expect(preview({ last: { text: null, mine: false } })).toBe('Shared an event');
  });
});
