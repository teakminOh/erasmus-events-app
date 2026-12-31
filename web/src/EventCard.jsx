import React from 'react';
import { Host } from './EventDetail.jsx';
import { day, month, places, startLabel } from './format.js';
import FriendsGoing from './FriendsGoing.jsx';
import Icon from './Icon.jsx';

/** One event in a list. The whole card opens it. `own` says that they posted it. */
export default function EventCard({ token, event, own = false, disabled, onOpen }) {
  const cancelled = event.status === 'CANCELLED'; // then nobody is going anymore
  return <button className="event" disabled={disabled} onClick={onOpen}>
    <span className="date-badge" aria-hidden="true">
      <span>{month.format(new Date(event.startsAt))}</span><strong>{day.format(new Date(event.startsAt))}</strong>
    </span>
    <span className="event-body">
      <strong id={'title-' + event.id}>{event.title}</strong>
      <Host event={event} compact />
      <span className="meta"><Icon name="calendar" size={16} />{startLabel(event.startsAt)}</span>
      <span className="meta"><Icon name="pin" size={16} />{event.place.name}</span>
      <span className="going">
        {own && <span className="pill yes">Your {event.kind === 'PLAN' ? 'plan' : 'event'}</span>}
        {cancelled ? <span className="pill cancelled">Cancelled</span> : <>
          {event.subscribed && <span className="pill yes"><Icon name="check" size={14} />You’re going</span>}
          {event.myStatus === 'WAITLISTED' && <span className="pill">On the waitlist</span>}
          <span className="meta"><Icon name="people" size={16} />{places(event)}</span>
          <FriendsGoing token={token} event={event} />
        </>}
      </span>
    </span>
  </button>;
}
