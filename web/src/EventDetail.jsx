import React from 'react';
import { date, price } from './format.js';

/** One event with its going count and the join/leave button. Joining is only possible while it is open. */
export default function EventDetail({ event, busy, error, onBack, onToggle }) {
  const closed = event.status !== 'PUBLISHED' || event.ended;
  return <main>
    <button className="link" disabled={busy} onClick={onBack}>← All events</button>
    {event.status === 'CANCELLED'
      ? <p className="banner cancelled"><strong>This event has been cancelled.</strong></p>
      : event.changedAt && <p className="banner">
        <strong>The time or place changed</strong> on {date.format(new Date(event.changedAt))}. The details below are up to date.
      </p>}
    <div className="category">{event.category.name}</div><h1>{event.title}</h1>
    <p>{event.description}</p>
    <dl><dt>When</dt><dd>{date.format(new Date(event.startsAt))} – {date.format(new Date(event.endsAt))}</dd>
      <dt>Where</dt><dd>{event.place.name} {event.place.address}</dd>
      <dt>Price</dt><dd>{Number(event.price) ? price.format(event.price) : 'Free'}</dd>
    </dl>
    <p aria-live="polite">{event.goingCount} going</p>
    <button disabled={busy || (!event.subscribed && closed)} onClick={onToggle}>
      {event.subscribed ? 'Not going anymore' : 'I’m going'}</button>
    {error && <p role="alert">{error}</p>}
  </main>;
}
