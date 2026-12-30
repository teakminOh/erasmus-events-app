import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { request } from './api.js';
import { startLabel } from './format.js';
import { openers, promptText } from './prompts.js';

/**
 * Say hi to someone, with an optional invite to one of your plans or an event you're going to (F8, F27). `prompt` is
 * the answer on their profile that this replies to (F29). The message starts empty, with ideas that fill it in, because
 * a message that is the same for everyone is rarely answered. Friends write to each other in their chat (F28).
 */
export default function HiForm({ person, invite = false, prompt = null, token, onSent, onClose, onExpire }) {
  const [events, setEvents] = useState(null);
  const [message, setMessage] = useState('');
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    const eventId = new FormData(event.currentTarget).get('eventId') || null;
    if (!message.trim() && !eventId) {
      setError('Write a message or add an invite.');
      input.current.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSent(await request('/friends/requests', { method: 'POST', token,
        data: { userId: person.id, message: message.trim() || null, eventId, prompt: prompt?.prompt ?? null } }));
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const title = invite ? `Invite ${person.firstName}` : `Say hi to ${person.firstName}`;
  const nothing = events?.length === 0;
  return <section className="manage" aria-labelledby="hi-title">
    <h2 id="hi-title">{title}</h2>
    <form onSubmit={submit}>
      {prompt && <blockquote className="quote">{promptText(prompt)}</blockquote>}
      <label>Your message
        <textarea ref={input} rows={3} maxLength={300} value={message} onChange={({ target }) => setMessage(target.value)}
          placeholder="Ask something only they can answer" autoFocus={!invite} />
      </label>
      {!message && <div className="ideas" role="group" aria-label="Ideas for a message">{openers(person, prompt).map(idea =>
        <button key={idea} type="button" className="secondary" onClick={() => { setMessage(idea); setError(''); input.current.focus(); }}>
          {idea}</button>)}</div>}
      {!events && <p role="status">Loading your events…</p>}
      {events?.length > 0 && <label>{invite ? 'Invite to' : 'Invite to an event (optional)'}
        <select name="eventId" defaultValue={invite ? events[0].id : ''} autoFocus={invite}>
          {!invite && <option value="">No invite</option>}
          {events.map(item => <option key={item.id} value={item.id}>{item.title} · {startLabel(item.startsAt)}</option>)}
        </select>
      </label>}
      {nothing && invite && <p className="notice">You can invite people to your own plans and to events you’re going to.
        Join an event or post a plan first.</p>}
      <p className="hint">If {person.firstName} accepts, you can write to each other here, and you each see which events the
        other is going to.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy || !events}>Send</button>
        <button type="button" className="text-button" onClick={onClose}>Back</button>
      </div>
    </form>
  </section>;
}
