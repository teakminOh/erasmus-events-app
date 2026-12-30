import { useEffect, useEffectEvent } from 'react';

/**
 * Calls `load` at once and again `ms` after each answer, while `active` and while the page is on the screen. It also
 * starts over when `version` changes. `load` gets `isCurrent()`, to ignore an answer that comes too late.
 */
export default function usePolling(load, { ms, active = true, version }) {
  const run = useEffectEvent(isCurrent => load(isCurrent));
  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    let timer;
    let busy = false;
    async function tick() {
      clearTimeout(timer);
      if (busy || document.hidden) return; // coming back to the page starts it again
      busy = true;
      await run(() => current);
      busy = false;
      if (current) timer = setTimeout(tick, ms);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      current = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, ms, version]);
}
