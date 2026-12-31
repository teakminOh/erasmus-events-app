import React, { useState } from 'react';

export const REASONS = { FAKE: 'Fake or a scam', SPAM: 'Spam', OFFENSIVE: 'Offensive or unsafe', OTHER: 'Something else' };

/**
 * Report a plan or event, or the person who posted it (F7), or a `person` from the list of people (F26);
 * a note they sent is filled in, because moderators can't see it otherwise. A moderator then decides; the reporter's name is not
 * shown to anyone else. `onSend` posts the report and rejects with the API error.
 */
export default function ReportForm({ event, person, onSend, onClose }) {
  const [open, setOpen] = useState(Boolean(person));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const noun = event?.kind === 'PLAN' ? 'plan' : 'event';
  const host = event?.kind === 'PLAN' ? event.hostName : event?.organisationName || event?.hostName;

  if (done) return <p className="banner" role="status">{done}</p>;
  if (!open) return <button type="button" className="text-button report-link" onClick={() => setOpen(true)}>
    Report this {noun}</button>;

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const details = form.get('details').trim();
    setBusy(true);
    setError('');
    try {
      await onSend({
        ...(person ? { userId: person.id }
          : form.get('target') === 'user' ? { userId: event.organiserId } : { eventId: event.id }),
        reason: form.get('reason'), details: details || null
      });
      setDone('Thanks for telling us. A moderator will look at it.');
    } catch (err) {
      if (err.status === 409) setDone('You have already reported this. A moderator will look at it.');
      else if (err.status !== 401) setError(err.message);
    } finally { setBusy(false); }
  }

  return <section className="manage report" aria-labelledby="report-title">
    <h2 id="report-title">{person ? 'Report ' + person.firstName : 'Report a problem'}</h2>
    <form onSubmit={submit}>
      {!person && <fieldset>
        <legend>What are you reporting?</legend>
        <label className="check"><input type="radio" name="target" value="event" defaultChecked /> This {noun}</label>
        <label className="check"><input type="radio" name="target" value="user" />
          {host ? `${host}, who posted it` : 'The person who posted it'}</label>
      </fieldset>}
      <label>What’s wrong?
        <select name="reason" defaultValue="FAKE">
          {Object.entries(REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Anything else a moderator should know? (optional)
        <textarea name="details" rows={3} maxLength={500}
          defaultValue={person?.message ? `Their message: “${person.message}”` : ""} />
      </label>
      <p className="hint">Only moderators see reports. The person you report isn’t told who reported them.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="danger" disabled={busy}>Send report</button>
        <button type="button" className="text-button" onClick={() => (person ? onClose() : setOpen(false))}>Back</button>
      </div>
    </form>
  </section>;
}
