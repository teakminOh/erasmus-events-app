import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Each new screen starts at the top, so its title is not hidden above the fold. Coming back to the `keep` screen,
 * such as the feed after an event page, returns to where the user left it.
 */
export default function useScrollTop(view, keep = null) {
  const shown = useRef(view);
  const kept = useRef(0);
  useEffect(() => {
    // Only scrolling on the kept screen counts, not the jump when another screen replaces it.
    const remember = () => { if (shown.current === keep) kept.current = window.scrollY; };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [keep]);
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    window.scrollTo(0, view === keep ? kept.current : 0);
  }, [view, keep]);
}
