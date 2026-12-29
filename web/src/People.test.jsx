import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request, requestPhoto } from './api.js';
import People from './People.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn() }));

const sofia = { id: 'p1', firstName: 'Sofia', homeCountry: 'ES', languages: ['es', 'en'], hasPhoto: true,
  arrival: 'SAME_DAY', sharedInterests: ['Trips', 'Food'], greatMatch: true };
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
    Element.prototype.scrollBy = vi.fn();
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

  it('says hi with a message ready to send, and an invite when asked', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia, marek] }
      : path === '/me/invitable-events' ? { items: [{ id: 'e1', title: 'Hike', startsAt: '2099-01-02T10:00:00Z' }] } : { friends: false }));
    const onSent = vi.fn();
    show({ onSent });
    await userEvent.click(await screen.findByRole('button', { name: 'Say hi to Sofia' }));
    expect(screen.getByLabelText('Your message')).toHaveValue('Hi Sofia! I like trips and food too. Want to meet up?');
    expect(await screen.findByLabelText('Invite to an event (optional)')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Invite Sofia to an event' }));
    expect(await screen.findByLabelText('Invite to')).toHaveValue('e1');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(request).toHaveBeenCalledWith('/friends/requests', { method: 'POST', token: 'jwt',
      data: { userId: 'p1', message: 'Hi Sofia! I like trips and food too. Want to meet up?', eventId: 'e1' } });
    expect(await screen.findByText(/Sent! You’ll be friends as soon as Sofia accepts/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Say hi to Sofia' })).not.toBeInTheDocument();
    expect(onSent).toHaveBeenCalled();
  });

  it('says so when the other person had already said hi', async () => {
    request.mockImplementation(async path => (path === '/me/people' ? { items: [sofia] }
      : path === '/me/invitable-events' ? { items: [] } : { friends: true }));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Say hi to Sofia' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/you’re friends now. Your message wasn’t sent/)).toBeInTheDocument();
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
    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
      request.mockResolvedValue({ items: [sofia, marek] });
    });
    const load = () => act(() => vi.advanceTimersByTimeAsync(0));
    const wait = ms => act(() => vi.advanceTimersByTimeAsync(ms));

    it('moves, holds under the pointer, and stops for good with the pause button', async () => {
      const { container } = show();
      await load();
      await wait(4000);
      expect(Element.prototype.scrollBy).toHaveBeenCalledTimes(1);
      const carousel = container.querySelector('.carousel');
      fireEvent.pointerEnter(carousel);
      await wait(9000);
      expect(Element.prototype.scrollBy).toHaveBeenCalledTimes(1);
      fireEvent.pointerLeave(carousel);
      await wait(4000);
      expect(Element.prototype.scrollBy).toHaveBeenCalledTimes(2);
      fireEvent.click(screen.getByRole('button', { name: 'Stop moving' }));
      await wait(9000);
      expect(Element.prototype.scrollBy).toHaveBeenCalledTimes(2);
    });

    it('stays still for students who asked for less motion, and the arrows still work', async () => {
      reducedMotion(true);
      show();
      await load();
      await wait(9000);
      expect(Element.prototype.scrollBy).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Next person' }));
      expect(Element.prototype.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }));
    });
  });
});
