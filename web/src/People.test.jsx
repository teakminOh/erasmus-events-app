import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request, requestPhoto } from './api.js';
import People from './People.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn() }));

const sofia = { id: 'p1', firstName: 'Sofia', homeCountry: 'ES', languages: ['es', 'en'], hasPhoto: true,
  arrival: 'SAME_DAY', sharedInterests: ['Trips', 'Food'], greatMatch: true, prompts: [{ prompt: 'TEACH_ME', answer: 'to surf' }] };
const marek = { id: 'p2', firstName: 'Marek', homeCountry: null, languages: [], hasPhoto: false,
  arrival: 'SAME_WEEK', sharedInterests: [], greatMatch: false };
const show = (props = {}) => render(<People token="jwt" user={{ id: 'me', discoverable: true }} onProfile={vi.fn()}
  onExpire={vi.fn()} onReport={vi.fn()} {...props} />);
const reducedMotion = matches => vi.stubGlobal('matchMedia', () => ({ matches }));

describe('Around the same time as you (F26)', () => {
  beforeEach(() => {
    request.mockReset();
    requestPhoto.mockReset().mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
    reducedMotion(false);
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    Element.prototype.scrollTo = vi.fn();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('shows who they are, what you share and a photo or an initial', async () => {
    request.mockResolvedValue({ items: [sofia, marek] });
    const { container } = show();
    const [first, second] = await screen.findAllByRole('listitem');
    expect(first).toHaveTextContent('Great match');
    expect(first).toHaveTextContent('You both like Trips and Food');
    expect(first).toHaveTextContent('Spain');
    expect(first).toHaveTextContent('Speaks Spanish and English');
    expect(first).toHaveTextContent('Same arrival day as you');
    expect(second).not.toHaveTextContent('Great match');
    expect(second.querySelector('.avatar')).toHaveTextContent('M');
    await waitFor(() => expect(container.querySelector('.avatar img')).toHaveAttribute('src', 'blob:photo'));
    expect(requestPhoto).toHaveBeenCalledTimes(1);
  });

  it('explains what others see and shows nobody until the student turns it on', async () => {
    request.mockImplementation(async path => (path === '/me' ? { id: 'me', discoverable: true } : { items: [] }));
    const onProfile = vi.fn();
    show({ user: { id: 'me', discoverable: false }, onProfile });
    expect(await screen.findByText(/They see your first name, photo/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show me and see who’s here' }));
    expect(request).toHaveBeenCalledWith('/me', { method: 'PATCH', token: 'jwt', data: { discoverable: true } });
    expect(onProfile).toHaveBeenCalledWith({ id: 'me', discoverable: true });
  });

  it('removes a person the student reports', async () => {
    request.mockResolvedValue({ items: [sofia, marek] });
    const onReport = vi.fn(async () => ({}));
    show({ onReport });
    await userEvent.click(await screen.findByRole('button', { name: 'Report Sofia' }));
    expect(screen.getByRole('heading', { name: 'Report Sofia' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(onReport).toHaveBeenCalledWith({ userId: 'p1', reason: 'FAKE', details: null });
    await waitFor(() => expect(within(screen.getByRole('list')).queryByText('Sofia')).not.toBeInTheDocument());
    expect(screen.getByText(/Thanks for telling us/)).toBeInTheDocument();
  });

  it('says hi with ideas instead of a ready message, and an invite when asked', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia, marek] }
      : path === '/me/invitable-events' ? { items: [{ id: 'e1', title: 'Hike', startsAt: '2099-01-02T10:00:00Z' }] } : { friends: false }));
    const onSent = vi.fn();
    show({ onSent });
    await userEvent.click(await screen.findByRole('button', { name: 'Say hi to Sofia' }));
    expect(screen.getByLabelText('Your message')).toHaveValue('');
    expect(await screen.findByLabelText('Invite to an event (optional)')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Write a message or add an invite.');
    expect(request).not.toHaveBeenCalledWith('/friends/requests', expect.anything());
    const ideas = within(screen.getByRole('group', { name: 'Ideas for a message' })).getAllByRole('button');
    expect(ideas).toHaveLength(3);
    await userEvent.click(ideas[1]);
    expect(screen.getByLabelText('Your message')).toHaveValue('Hi Sofia! I’m into trips too. Any plans for this month?');
    await userEvent.click(screen.getByRole('button', { name: 'Invite Sofia to an event' }));
    expect(await screen.findByLabelText('Invite to')).toHaveValue('e1');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(request).toHaveBeenCalledWith('/friends/requests', { method: 'POST', token: 'jwt',
      data: { userId: 'p1', message: null, eventId: 'e1', prompt: null } });
    expect(await screen.findByText(/Sent! You’ll be friends as soon as Sofia accepts/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Say hi to Sofia' })).not.toBeInTheDocument();
    expect(onSent).toHaveBeenCalled();
  });

  it('drops "Sent!" once the request is no longer waiting', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia] }
      : path === '/me/invitable-events' ? { items: [] } : { friends: false }));
    const props = { token: 'jwt', user: { id: 'me', discoverable: true }, onProfile: vi.fn(), onExpire: vi.fn(), onReport: vi.fn() };
    const { rerender } = render(<People {...props} contacts={{ friends: [], sent: [] }} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Say hi to Sofia' }));
    await userEvent.type(screen.getByLabelText('Your message'), 'Hi!');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Sent! You’ll be friends/)).toBeInTheDocument();
    rerender(<People {...props} contacts={{ friends: [], sent: [sofia] }} />);
    expect(screen.getByText(/Sent! You’ll be friends/)).toBeInTheDocument();
    rerender(<People {...props} contacts={{ friends: [sofia], sent: [] }} />);
    expect(screen.queryByText(/Sent! You’ll be friends/)).not.toBeInTheDocument();
  });

  it('replies to an answer on the profile', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia] }
      : path === '/me/invitable-events' ? { items: [] } : { friends: false }));
    const { container } = show();
    await userEvent.click(await screen.findByRole('button', { name: 'Reply to Sofia: Teach me… to surf' }));
    expect(container.querySelector('.quote')).toHaveTextContent('Teach me… to surf');
    await userEvent.click(screen.getByRole('button', { name: 'I could help with that! When are you free?' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(request).toHaveBeenCalledWith('/friends/requests', { method: 'POST', token: 'jwt',
      data: { userId: 'p1', message: 'I could help with that! When are you free?', eventId: null, prompt: 'TEACH_ME' } });
  });

  it('says so when the other person had already said hi', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia] }
      : path === '/me/invitable-events' ? { items: [] } : { friends: true }));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Say hi to Sofia' }));
    await userEvent.type(screen.getByLabelText('Your message'), 'Hi!');
    await userEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/you’re friends now. Your message is in your chat/)).toBeInTheDocument();
  });

  it('is not shown when the API doesn’t have it, and signs out when the session ended', async () => {
    request.mockRejectedValue(Object.assign(new Error(), { status: 404 }));
    const { container, unmount } = show();
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    unmount();
    request.mockRejectedValue(Object.assign(new Error(), { status: 401 }));
    const onExpire = vi.fn();
    show({ onExpire });
    await waitFor(() => expect(onExpire).toHaveBeenCalled());
  });

  describe('moving by itself', () => {
    const five = [sofia, marek, ...['Jonas', 'Luca', 'Eleni'].map((firstName, i) => ({ ...marek, id: 'x' + i, firstName }))];
    const left = () => Element.prototype.scrollTo.mock.lastCall[0].left;
    beforeEach(() => {
      vi.useFakeTimers();
      // Two cards fit. Each card is 220 px further than the one before it.
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(440);
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function () {
        return [...this.parentElement.children].indexOf(this) * 220;
      });
      request.mockResolvedValue({ items: five });
    });
    const wait = ms => act(() => vi.advanceTimersByTimeAsync(ms));
    const moved = times => expect(Element.prototype.scrollTo).toHaveBeenCalledTimes(times);

    it('moves by a full page of new people, and only holds while the pointer is on it', async () => {
      const { container } = show();
      await wait(0);
      await wait(6000);
      moved(1);
      expect(left()).toBe(440);
      const carousel = container.querySelector('.carousel');
      fireEvent.pointerEnter(carousel);
      await wait(20000);
      moved(1);
      fireEvent.pointerLeave(carousel);
      await wait(6000);
      moved(2);
      // Marked as empty, so the last page has one person and nobody from the page before.
      expect(left()).toBe(880);
      expect(container.querySelectorAll('.filler')).toHaveLength(1);
      await wait(6000);
      expect(left()).toBe(0);
    });

    it('has an arrow on each side, which go round at the ends', async () => {
      show();
      await wait(0);
      fireEvent.click(screen.getByRole('button', { name: 'Previous people' }));
      expect(left()).toBe(880);
      fireEvent.click(screen.getByRole('button', { name: 'Next people' }));
      expect(left()).toBe(0);
    });

    it('stops for good when touched, and holds while a form is open', async () => {
      const { container } = show();
      await wait(0);
      fireEvent.click(screen.getByRole('button', { name: 'Report Sofia' }));
      await wait(20000);
      moved(0);
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      await wait(6000);
      moved(1);
      fireEvent.pointerDown(container.querySelector('.carousel'), { pointerType: 'touch' });
      await wait(20000);
      moved(1);
    });

    it('stays still for students who asked for less motion, and the arrows still work', async () => {
      reducedMotion(true);
      show();
      await wait(0);
      await wait(20000);
      moved(0);
      fireEvent.click(screen.getByRole('button', { name: 'Next people' }));
      expect(Element.prototype.scrollTo).toHaveBeenCalledWith({ left: 440, behavior: 'auto' });
    });

    it('has no arrows when everyone fits', async () => {
      request.mockResolvedValue({ items: [sofia, marek] });
      show();
      await wait(0);
      expect(screen.queryByRole('button', { name: 'Next people' })).not.toBeInTheDocument();
    });
  });
});
