import React, { useState } from 'react';
import { date, price } from './format.js';

/**
 * One event with its going count and the join/leave button. Joining is only possible while it is open.
 * The event's own organiser can also edit or cancel it while it is published and hasn't ended (F3).
 */
export default function EventDetail({ event, busy, error, onBack, onToggle, onHide, canManage, onEdit, onCancelEvent }) {
  const [confirming, setConfirming] = useState(false);
  const closed = event.status !== 'PUBLISHED' || event.ended;
  const manageable = canManage && !closed;
  return <main>
    <button className="link" disabled={busy} onClick={onBack}>← All events</button>
    {event.status === 'CANCELLED'
      ? <p className="banner cancelled"><strong>This event has been cancelled.</strong></p>
      : event.changedAt && <p className="banner">
        <strong>The time or place changed</strong> on {date.format(new Date(event.changedAt))}. The details below are up to date.
      </p>}
    <div className="category">{event.category.name}</div><h1>{event.title}</h1>
    {event.organisationName && <p className="organiser">Organised by {event.organisationName}</p>}
    <p>{event.description}</p>
    <dl><dt>When</dt><dd>{date.format(new Date(event.startsAt))} – {date.format(new Date(event.endsAt))}</dd>
      <dt>Where</dt><dd>{event.place.name}{event.place.address && ', ' + event.place.address}</dd>
      <dt>Price</dt><dd>{Number(event.price) ? price.format(event.price) : 'Free'}</dd>
      {event.ticketLink && <><dt>Tickets</dt>
        <dd><a href={event.ticketLink} target="_blank" rel="noopener noreferrer">Buy tickets (opens the seller’s site)</a></dd></>}
    </dl>
    <p aria-live="polite">{event.goingCount} going</p>
    <div className="actions">
      <button disabled={busy || (!event.subscribed && closed)} onClick={onToggle}>
        {event.subscribed ? 'Not going anymore' : 'I’m going'}</button>
      {onHide && !canManage && <button type="button" className="text-button" disabled={busy} onClick={onHide}>
        Not interested</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {manageable && <section className="manage" aria-labelledby="manage-title">
      <h2 id="manage-title">Your event</h2>
      {confirming
        ? <div className="actions">
          <p>Cancel this event? Everyone going will be told by email. This can’t be undone.</p>
          <button className="danger" disabled={busy} onClick={onCancelEvent}>Yes, cancel the event</button>
          <button type="button" className="text-button" onClick={() => setConfirming(false)}>Keep it</button>
        </div>
        : <div className="actions">
          <button disabled={busy} onClick={onEdit}>Edit event</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setConfirming(true)}>Cancel event</button>
        </div>}
    </section>}
  </main>;
}
