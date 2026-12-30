import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import { friendsGoing, places, startLabel } from './format.js';
import Icon from './Icon.jsx';
import { QUICK_PLANS } from './quickPlans.js';

const WEEK = 7 * 24 * 3600_000;

/** Plans by other students this week that someone can still join. */
export function openPlans(items, userId) {
  return items.filter(item => item.kind === 'PLAN' && item.organiserId !== userId && item.placesLeft !== 0
    && !item.subscribed && item.myStatus !== 'WAITLISTED').slice(0, 4);
}

/**
 * "New here? Meet people this week" (F25): the first thing a student sees. It shows plans they can join with one
 * tap and quick plans to ask others to meet them.
 */
export default function MeetPeople({ token, user, onExpire, onOpen, onJoined, onQuickPlan, onSeeAll, changed = {}, version = 0 }) {
  const [loaded, setPlans] = useState(null);
  // A plan joined or changed elsewhere, such as on its own page, is updated here too.
  const plans = loaded && openPlans(loaded.map(plan => changed[plan.id] ?? plan), user.id);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const failed = useEffectEvent(err => { if (err.status === 401) onExpire(); else setPlans([]); });
  useEffect(() => {
    let current = true;
    const to = new Date(Date.now() + WEEK).toISOString();
    request('/events?kind=PLAN&limit=20&to=' + encodeURIComponent(to), { token }).then(
      result => { if (current) setPlans(openPlans(result.items, user.id)); },
      err => { if (current) failed(err); });
    return () => { current = false; };
  }, [token, user.id, version]);

  async function join(plan) {
    setBusy(plan.id);
    setError('');
    try {
      const joined = await request('/events/' + plan.id + '/subscription', { method: 'PUT', token });
      setPlans(previous => previous.filter(item => item.id !== plan.id));
      onJoined(joined);
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(''); }
  }

  return <section className="meet" aria-labelledby="meet-title">
    <h2 id="meet-title">New here? Meet people this week</h2>
    {plans === null ? <p role="status">Looking for plans…</p>
      : plans.length === 0 ? <p>No plans yet this week. Be the first: post one and people will join.</p>
        : <ul className="meet-plans">{plans.map(plan => <li key={plan.id}>
          <button type="button" className="link" onClick={() => onOpen(plan)}><strong>{plan.title}</strong></button>
          <span className="meta"><Icon name="calendar" size={16} />{startLabel(plan.startsAt)}</span>
          <span className="meta"><Icon name="user" size={16} />Plan by {plan.hostName} · {places(plan)}</span>
          {friendsGoing(plan) && <span className="pill friends"><Icon name="user" size={14} />{friendsGoing(plan)}</span>}
          <button type="button" disabled={busy !== ''} onClick={() => join(plan)}
            aria-label={'I’m in: ' + plan.title}><Icon name="check" />I’m in</button>
        </li>)}</ul>}
    {plans?.length > 0 && onSeeAll && <button type="button" className="text-button" onClick={onSeeAll}>See all plans</button>}
    {error && <p role="alert">{error}</p>}
    <h3>Ask people to meet you</h3>
    <div className="quick-plans">{QUICK_PLANS.map(plan => <button key={plan.key} type="button" className="secondary"
      onClick={() => onQuickPlan(plan)}><span aria-hidden="true">{plan.emoji}</span> {plan.label}</button>)}</div>
  </section>;
}
