import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import { startLabel } from './format.js';
import Icon from './Icon.jsx';

const FIRST = 4;

/**
 * "For you" (F19, #39): upcoming events ranked by the student's interests, then by the friends going (F9), then,
 * with personalisation on, by the categories they joined before, then by how many are going. Every event says why it is there (rule 12). A plain
 * database query, so it loads with the page. Events the student has just joined or hidden drop out.
 */
export default function ForYou({ token, onExpire, onOpen, changed = {}, hiddenIds = [], version = 0 }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);

  const loaded = useEffectEvent((result, err) => {
    if (result) { setItems(result.items); setError(''); }
    else if (err.status === 401) onExpire();
    // Only the hosted API (PostgreSQL) has the endpoint; without it there is simply nothing to show.
    else if (err.status === 404) setItems([]);
    else setError('“For you” isn’t available right now. Try again later.');
  });
  useEffect(() => {
    let current = true;
    request('/me/for-you', { token }).then(result => { if (current) loaded(result); },
      err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token, version]);

  const left = items?.filter(item => {
    const now = changed[item.eventId];
    return !hiddenIds.includes(item.eventId) && !now?.subscribed && now?.myStatus !== 'WAITLISTED';
  });
  if (!error && !left?.length) return null;
  const shown = all ? left : left?.slice(0, FIRST);

  return <section className="surprise for-you" aria-labelledby="for-you-title">
    <h2 id="for-you-title">For you</h2>
    {error && <p role="alert">{error}</p>}
    {shown && <ul className="surprise-picks">{shown.map(item => <li key={item.eventId}>
      <button type="button" className="link" onClick={() => onOpen(item.eventId)}><strong>{item.title}</strong></button>
      <span className="meta"><Icon name="calendar" size={16} />{startLabel(item.startsAt)}</span>
      <p>{item.reason}</p>
    </li>)}</ul>}
    {!all && left?.length > FIRST && <button type="button" className="text-button" onClick={() => setAll(true)}>
      Show all {left.length}</button>}
  </section>;
}
