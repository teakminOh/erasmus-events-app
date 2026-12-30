import React, { useState } from 'react';
import { date, places, price, when } from './format.js';
import { countryName } from './erasmus.js';
import FriendsGoing from './FriendsGoing.jsx';
import Icon from './Icon.jsx';
import ReportForm from './ReportForm.jsx';
import { accentStyle } from './theme.js';

/**
 * One event with its going count and the join/leave button. Joining is only possible while it is open.
 * The event's own organiser can also edit or cancel it while it is published and hasn't ended (F3). `share` is the way
 * to send it to a friend.
 */
export default function EventDetail({ token, event, busy, error, onBack, onToggle, onHide, canManage, onEdit, onCancelEvent,
  onReport, backTo = 'All events', share = null }) {
  const [confirming, setConfirming] = useState(false);
  const plan = event.kind === 'PLAN';
  const noun = plan ? 'plan' : 'event';
  const waiting = event.myStatus === 'WAITLISTED';
  const full = event.capacity != null && event.placesLeft === 0;
  const closed = event.status !== 'PUBLISHED' || event.ended;
  const manageable = canManage && !closed;
  return <main style={accentStyle(event.category)}>
    <button className="link" disabled={busy} onClick={onBack}>← {backTo}</button>
    {event.status === 'CANCELLED'
      ? <p className="banner cancelled"><strong>This {noun} has been cancelled.</strong></p>
      : event.changedAt && <p className="banner"><span>
        <strong>The time or place changed</strong> on {date.format(new Date(event.changedAt))}. The details below are up to date.
      </span></p>}
    <div className="event-hero">
      <span className="category">{event.category.name}</span>
      <h1>{event.title}</h1>
      <Host event={event} />
      {event.description && <p className="description">{event.description}</p>}
    </div>
    <dl className="facts">
      <div><dt><Icon name="calendar" />When</dt>
        <dd>{when(event.startsAt, event.endsAt)}</dd></div>
      <div><dt><Icon name="pin" />Where</dt>
        <dd>{event.place.name}{event.place.address && ', ' + event.place.address}
          <br /><a href={mapsLink(event.place)} target="_blank" rel="noopener noreferrer">Open in Maps</a></dd></div>
      <div><dt><Icon name="euro" />Price</dt>
        <dd>{Number(event.price) ? price.format(event.price) : 'Free'}</dd></div>
      {event.ticketLink && <div><dt><Icon name="ticket" />Tickets</dt>
        <dd><a href={event.ticketLink} target="_blank" rel="noopener noreferrer">Buy tickets (opens the seller’s site)</a></dd></div>}
    </dl>
    <div className="join">
      <p className="count" aria-live="polite"><Icon name="people" size={22} />{places(event)}</p>
      {!closed && <FriendsGoing token={token} event={event} />}
      <div className="actions">
        {/* The host of a plan is always there; to call it off they cancel the plan. A host who joined it before
            this rule can still leave, to give the place back. */}
        {(!(plan && canManage) || event.subscribed || waiting) && <button className={event.subscribed || waiting ? 'secondary' : undefined}
          disabled={busy || (!event.subscribed && !waiting && closed)} onClick={onToggle}>
          {event.subscribed ? 'Not going anymore'
            : waiting ? 'Leave the waitlist'
              : full ? 'Join the waitlist' : <><Icon name="check" />I’m going</>}</button>}
        {onHide && !canManage && <button type="button" className="text-button" disabled={busy} onClick={onHide}>
          Not interested</button>}
      </div>
    </div>
    {!closed && share}
    {waiting && !closed && <p className="banner" role="status">You’re number {event.waitlistPosition} on the waitlist. We’ll email
      you if a place opens up.</p>}
    {!waiting && !event.subscribed && full && !closed && event.waitlistCount > 0 &&
      <p className="hint">{event.waitlistCount} already waiting.</p>}
    {event.participants
      ? <section className="people" aria-labelledby="people-title">
        <h2 id="people-title">Who’s going</h2>
        {/* The host of a plan is listed first: they are there even though they don't take a place. */}
        {(event.participants.length > 0 || (plan && event.hostName)) && <ul className="names">
          {plan && event.hostName && <li>{event.hostName} · host</li>}
          {event.participants.map((person, i) => <li key={i}>
            {person.firstName}{person.homeCountry && <span className="country"> · {countryName(person.homeCountry)}</span>}
          </li>)}</ul>}
        {event.participants.length === 0 && <p>{plan ? 'Nobody has joined yet.' : 'Nobody yet.'}</p>}
        {event.chatLink && <a className="button" href={event.chatLink} target="_blank" rel="noopener noreferrer">
          Open the group chat</a>}
      </section>
      : !closed && <p className="hint">Join to see who’s going and get the group chat link.</p>}
    {error && <p role="alert">{error}</p>}
    {manageable && <section className="manage" aria-labelledby="manage-title">
      <h2 id="manage-title">Your {noun}</h2>
      {confirming
        ? <div className="actions">
          <p>Cancel this {noun}? Everyone going will be told by email. This can’t be undone.</p>
          <button className="danger" disabled={busy} onClick={onCancelEvent}>Yes, cancel the {noun}</button>
          <button type="button" className="text-button" onClick={() => setConfirming(false)}>Keep it</button>
        </div>
        : <div className="actions">
          <button disabled={busy} onClick={onEdit}>Edit {noun}</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setConfirming(true)}>Cancel {noun}</button>
        </div>}
    </section>}
    {onReport && !canManage && <ReportForm key={'report ' + event.id} event={event} onSend={onReport} />}
  </main>;
}

/** A Google Maps search for the place, opened only when the student taps it. */
function mapsLink(place) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([place.name, place.address].filter(Boolean).join(', '));
}

/** Who posted it: a student's plan (F20), or an official event from a verified organiser (F2, rule 4). */
export function Host({ event, compact = false }) {
  if (event.kind === 'PLAN') {
    if (!event.hostName) return null;
    const by = <><Icon name="user" size={compact ? 16 : 18} />Plan by {event.hostName}</>;
    return compact ? <span className="meta">{by}</span> : <p className="organiser">{by}</p>;
  }
  const badge = <span className="pill official"><Icon name="shield" size={14} />Verified organiser</span>;
  if (compact) return badge;
  const name = event.organisationName || event.hostName;
  return <div className="organiser-row">
    {name && <p className="organiser"><Icon name="shield" />Organised by {name}</p>}{badge}
  </div>;
}
