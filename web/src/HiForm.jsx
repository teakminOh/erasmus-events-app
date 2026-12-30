import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import { startLabel } from './format.js';

const list = new Intl.ListFormat('en');

/** A first message to start from, so saying hi takes one tap. */
export function opening(person) {
  const shared = person.sharedInterests ?? [];
  return `Hi ${person.firstName}! ` + (shared.length > 0
    ? `I like ${list.format(shared.map(name => name.toLowerCase()))} too. Want to meet up?`
    : 'We arrived around the same time. Want to meet up?');
}

/**
 * Say hi to someone, with an optional invite to one of your plans or an event you're going to (F8, F27). For a
 * friend it is only the invite: friends write to each other on Instagram or WhatsApp.
 */
export default function HiForm({ person, friend = false, invite = false, token, onSent, onClose, onExpire }) {
  const [events, setEvents] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inviting = friend || invite;

  const loaded = useEffectEvent((result, err) => {
    if (result) setEvents(result.items);
    else if (err.status === 401) onExpire();
    else { setEvents([]); setError(err.message); }
  });
  useEffect(() => {
    let current = true;
    request('/me/invitable-events', { token }).then(result => { if (current) loaded(result); },
      err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const eventId = form.get('eventId') || null;
    setBusy(true);
    setError('');
    try {
      let result;
      if (friend) result = await request('/friends/' + person.id + '/invites', { method: 'POST', token, data: { eventId } });
      else result = await request('/friends/requests', { method: 'POST', token,
        data: { userId: person.id, message: form.get('message').trim() || null, eventId } });
      onSent(result);
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const title = inviting ? `Invite ${person.firstName}` : `Say hi to ${person.firstName}`;
  const nothing = events?.length === 0;
  return <section className="manage" aria-labelledby="hi-title">
    <h2 id="hi-title">{title}</h2>
    <form onSubmit={submit}>
      {!friend && <label>Your message
        <textarea name="message" rows={3} maxLength={300} defaultValue={opening(person)} autoFocus={!inviting} />
      </label>}
      {!events && <p role="status">Loading your events…</p>}
      {events?.length > 0 && <label>{inviting ? 'Invite to' : 'Invite to an event (optional)'}
        <select name="eventId" defaultValue={inviting ? events[0].id : ''} autoFocus={inviting}>
          {!inviting && <option value="">No invite</option>}
          {events.map(item => <option key={item.id} value={item.id}>{item.title} · {startLabel(item.startsAt)}</option>)}
        </select>
      </label>}
      {nothing && inviting && <p className="notice">You can invite people to your own plans and to events you’re going to.
        Join an event or post a plan first.</p>}
      {!friend && <p className="hint">If {person.firstName} accepts, you each see which events the other is going to.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {!(friend && !events?.length) && <button disabled={busy || !events}>{friend ? 'Send invite' : 'Send'}</button>}
        <button type="button" className="text-button" onClick={onClose}>Back</button>
      </div>
    </form>
  </section>;
}
