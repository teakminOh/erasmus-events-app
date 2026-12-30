import { useEffect, useLayoutEffect, useRef } from 'react';

const NONE = [];

/**
 * Each new screen starts at the top, so its title is not hidden above the fold. Coming back to one of the `keep`
 * screens, such as the feed after an event page, returns to where the user left it.
 */
export default function useScrollTop(view, keep = NONE) {
  const shown = useRef(view);
  const kept = useRef({});
  useEffect(() => {
    // Only scrolling on a kept screen counts, not the jump when another screen replaces it.
    const remember = () => { if (keep.includes(shown.current)) kept.current[shown.current] = window.scrollY; };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [keep]);
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    window.scrollTo(0, kept.current[view] ?? 0);
  }, [view, keep]);
}
