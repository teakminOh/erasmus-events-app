import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import { date } from './format.js';

/**
 * Moderators review organiser requests (F2, #22). Opening the ID card makes you the request's reviewer, so only you
 * can see it; the link expires after two minutes and the photo is deleted once you decide.
 */
export default function ModeratorQueue({ token, onBack, onExpire }) {
  const [pending, setPending] = useState(null);
  const [open, setOpen] = useState(null); // { id, url } of the request being reviewed
  const [rejecting, setRejecting] = useState(false);
  const [reasonError, setReasonError] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loaded = useEffectEvent((result, err) => {
    if (result) setPending(result);
    else if (err.status === 401) onExpire();
    else setError(err.message);
  });
  useEffect(() => {
    let current = true;
    request('/verification-requests', { token })
      .then(result => { if (current) loaded(result); }, err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token]);

  async function call(action) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }
  function viewCard(id) {
    call(async () => {
      const card = await request('/verification-requests/' + id + '/id-card-url', { token });
      setOpen({ id, url: card.url });
      setRejecting(false);
      setStatus('');
    });
  }
  function decide(decision, reason) {
    call(async () => {
      await request('/verification-requests/' + open.id + '/decision', { method: 'POST', token,
        data: { decision, reason: reason || null } });
      setPending(previous => previous.filter(item => item.id !== open.id));
      setOpen(null);
      setStatus(decision === 'APPROVED' ? 'Approved: the student is now an organiser.' : 'Rejected: the student will see your reason.');
    });
  }
  function reject(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason').trim();
    if (!reason) return setReasonError('Give the student a reason.');
    setReasonError('');
    decide('REJECTED', reason);
  }

  return <main>
    <button className="link" onClick={onBack}>← All events</button>
    <h1>Organiser requests</h1>
    <p aria-live="polite">{status}</p>
    {error && <p role="alert">{error}</p>}
    {!pending && !error && <p role="status">Loading…</p>}
    {pending?.length === 0 && <p>No requests are waiting.</p>}
    <ul className="requests">{pending?.map(item => <li key={item.id} className="request">
      <div>
        <strong>{item.organisationName || 'Individual organiser (no association)'}</strong>
        <span>Sent {date.format(new Date(item.submittedAt))}</span>
      </div>
      {open?.id === item.id
        ? <div className="review">
          <img src={open.url} alt="ID card sent with this request" />
          <p className="hint">This link expires in two minutes. The photo is deleted when you decide.</p>
          {rejecting
            ? <form onSubmit={reject} noValidate>
              <label>Reason for the student
                <textarea name="reason" rows={3} maxLength={500} aria-invalid={reasonError ? 'true' : undefined}
                  aria-describedby={reasonError ? 'reason-error' : undefined} />
              </label>
              {reasonError && <p id="reason-error" role="alert">{reasonError}</p>}
              <div className="actions">
                <button className="danger" disabled={busy}>Reject</button>
                <button type="button" className="text-button" onClick={() => setRejecting(false)}>Back</button>
              </div>
            </form>
            : <div className="actions">
              <button disabled={busy} onClick={() => decide('APPROVED')}>Approve</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => setRejecting(true)}>Reject…</button>
            </div>}
        </div>
        : <button disabled={busy} onClick={() => viewCard(item.id)}>Review</button>}
    </li>)}</ul>
  </main>;
}
