import { useCallback, useLayoutEffect, useRef } from 'react';

const showsHeading = () => document.querySelector('main:not([hidden]) h1');

/**
 * Keyboard and screen reader users follow the page: opening one (an event or a form) moves the focus to its title, and
 * closing it returns the focus to what opened it. `page` names the open page, or is null. Call the returned function
 * right before opening one, because the button that was used is disabled while the page loads.
 */
export default function usePageFocus(page) {
  const shown = useRef(page);
  const opener = useRef(null);
  useLayoutEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    // Somebody who pressed something that is still there, such as a tab, stays on it.
    if (!page && document.activeElement !== document.body) return;
    if (!page) opener.current?.focus({ preventScroll: true });
    if (!page && opener.current && document.activeElement === opener.current) return;
    const heading = showsHeading();
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true }); // useScrollTop decides what is in view
  }, [page]);
  return useCallback(() => {
    const element = document.activeElement;
    opener.current = element === document.body ? null : element;
  }, []);
}
