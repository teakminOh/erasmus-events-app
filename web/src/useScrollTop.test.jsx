import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useScrollTop from './useScrollTop.js';

function scrollPageTo(y) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
}

const KEEP = ['feed', 'people'];

describe('useScrollTop', () => {
  afterEach(() => { vi.restoreAllMocks(); scrollPageTo(0); });

  it('opens each new screen at the top and returns to the feed where the user left it', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { rerender } = renderHook(({ view }) => useScrollTop(view, KEEP), { initialProps: { view: 'feed' } });
    expect(scrollTo).not.toHaveBeenCalled();

    scrollPageTo(1800);
    rerender({ view: 'event e1' });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    scrollPageTo(300); // scrolling on the event page does not count for the feed
    rerender({ view: 'feed' });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1800);

    rerender({ view: 'people' }); // each kept screen has its own place
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
  });

  it('does not scroll when the screen stays the same', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { rerender } = renderHook(({ view }) => useScrollTop(view), { initialProps: { view: 'login' } });
    rerender({ view: 'login' });
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
