import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import EventCard from './EventCard.jsx';
import { accentStyle } from './theme.js';

/**
 * "My events" (F30): what the student goes to, waits for or posted, soonest first. It loads each time it comes on the
 * screen, so it is right after the student joined or left something elsewhere.
 */
export default function MyEvents({ token, userId, active, disabled, onOpen, onFind, onExpire }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [asked, setAsked] = useState(0);

  const loaded = useEffectEvent((result, err) => {
    if (result) { setItems(result.items); setError(''); }
    else if (err.status === 401) onExpire();
    else setError('Your events could not be loaded.');
  });
  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    request('/events?mine=true&limit=100', { token, signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) loaded(result); },
      err => { if (!controller.signal.aborted) loaded(null, err); });
    return () => controller.abort();
  }, [token, active, asked]);

  return <>
    {error && <div className="empty"><p role="alert">{error}</p>
      <button type="button" onClick={() => setAsked(asked + 1)}>Try again</button></div>}
    {!items && !error && <p role="status">Loading your events…</p>}
    {items?.length === 0 && !error && <div className="empty">
      <p>Nothing planned yet. Events you join, wait for or post are listed here.</p>
      <button type="button" onClick={onFind}>Find something to do</button></div>}
    {items?.length > 0 && <ul className="events my-events">{items.map(item => <li key={item.id} style={accentStyle(item.category)}>
      <EventCard token={token} event={item} own={item.organiserId === userId} disabled={disabled}
        onOpen={() => onOpen(item.id)} />
    </li>)}</ul>}
  </>;
}
