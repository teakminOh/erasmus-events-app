import React, { useState } from 'react';
import { request } from './api.js';
import { date } from './format.js';
import Icon from './Icon.jsx';

/**
 * "Surprise me" (AI1, #55): a few events outside the student's usual categories, each with a reason. The picks are
 * computed in the background, so opening this never waits for the AI. AI reasons are labelled as suggestions, and
 * rule-based picks (when the AI was unavailable) say so.
 */
export default function SurpriseMe({ token, onExpire, onOpen }) {
  const [picks, setPicks] = useState(null); // null: not opened yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setBusy(true);
    setError('');
    try {
      setPicks((await request('/me/surprise-me', { token })).items);
    } catch (err) {
      if (err.status === 401) onExpire();
      // Only the hosted API (PostgreSQL) has the endpoint; without it there are simply no picks yet.
      else if (err.status === 404) setPicks([]);
      else setError('Surprise me isn’t available right now. Try again later.');
    } finally { setBusy(false); }
  }

  return <section className="surprise" aria-labelledby="surprise-title">
    <div className="title-row">
      <h2 id="surprise-title">Try something new</h2>
      <button type="button" className="secondary" disabled={busy} onClick={open}>
        <Icon name="sparkle" />{picks === null ? 'Surprise me' : 'Refresh'}</button>
    </div>
    {busy && <p role="status">Finding surprises…</p>}
    {error && <p role="alert">{error}</p>}
    {picks?.length === 0 && <p>No surprises yet. Picks are refreshed every few hours.</p>}
    {picks?.length > 0 && <ul className="surprise-picks">{picks.map(pick => <li key={pick.eventId}>
      <button type="button" className="link" onClick={() => onOpen(pick.eventId)}><strong>{pick.title}</strong></button>
      <span className="meta"><Icon name="calendar" size={16} />{date.format(new Date(pick.startsAt))}</span>
      <p>{pick.reason}</p>
      <span className={pick.fallback ? 'pill' : 'pill ai'}>
        {pick.fallback ? 'Picked by simple rules' : 'AI suggestion: may not be perfect'}</span>
    </li>)}</ul>}
  </section>;
}
