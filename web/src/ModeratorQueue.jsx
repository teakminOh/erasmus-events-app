import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import { date } from './format.js';
import { promptText } from './prompts.js';
import { REASONS } from './ReportForm.jsx';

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
        <strong>{item.applicantName}</strong>
        <span>{item.organisationName || 'Individual organiser (no association)'}</span>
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
        : item.hasPhoto === false
          ? <p className="hint">The photo of their ID card hasn’t arrived, so there is nothing to review yet. They can send it again.</p>
          : <button disabled={busy} onClick={() => viewCard(item.id)}>Review</button>}
    </li>)}</ul>
    <ReportQueue token={token} onExpire={onExpire} />
  </main>;
}

const DECISIONS = {
  DISMISS: 'Dismissed: nothing changes, and the reports on it are closed.',
  REMOVE_EVENT: 'Removed: nobody can see it anymore.',
  SUSPEND_USER: 'Suspended: they are signed out and can’t sign in again.'
};

/**
 * Open reports of events, plans and people (F7). Deciding one closes every open report on the same target. The
 * reporter's name isn't shown: the decision is about the content.
 */
function ReportQueue({ token, onExpire }) {
  const [reports, setReports] = useState(null);
  const [confirm, setConfirm] = useState(null); // { id } waiting for "Yes"
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false); // the published demo moderator may not see or decide reports

  const loaded = useEffectEvent((result, err) => {
    if (result) setReports(result);
    else if (err.status === 401) onExpire();
    else if (err.status === 403) setShared(true);
    else setError(err.message);
  });
  useEffect(() => {
    let current = true;
    request('/reports?status=OPEN', { token })
      .then(result => { if (current) loaded(result); }, err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token]);

  async function decide(item, decision) {
    setBusy(true);
    setError('');
    try {
      await request('/reports/' + item.id + '/decision', { method: 'POST', token, data: { decision } });
      setReports(previous => previous.filter(r => item.eventId ? r.eventId !== item.eventId : r.userId !== item.userId));
      setConfirm(null);
      setStatus(DECISIONS[decision]);
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="reports-title">
    <h2 id="reports-title">Reports</h2>
    <p aria-live="polite">{status}</p>
    {error && <p role="alert">{error}</p>}
    {shared && <p className="hint">Reports can only be seen and decided with a personal moderator account.</p>}
    {!reports && !error && !shared && <p role="status">Loading…</p>}
    {reports?.length === 0 && <p>No reports are waiting.</p>}
    <ul className="requests">{reports?.map(item => {
      const action = item.eventId ? 'REMOVE_EVENT' : 'SUSPEND_USER';
      const label = item.eventId ? 'Remove it' : 'Suspend them';
      return <li key={item.id} className="request">
        <div>
          {item.userId && <Avatar token={token} id={item.userId} name={item.userName} />}
          <strong>{item.eventId ? item.eventTitle : item.userName}</strong>
          {item.prompts?.map(answer => <span key={answer.prompt}>On their profile: “{promptText(answer)}”</span>)}
          <span>{item.eventId ? 'Event or plan' : 'Person'} · {REASONS[item.reason]}
            {item.openReports > 1 && ` · ${item.openReports} open reports`} · Sent {date.format(new Date(item.createdAt))}</span>
          {item.details && <p>“{item.details}”</p>}
        </div>
        {confirm?.id === item.id
          ? <div className="actions">
            <p>{item.eventId ? 'Remove this for everyone?' : 'Suspend this account?'} This can’t be undone here.</p>
            <button className="danger" disabled={busy} onClick={() => decide(item, action)}>Yes, {label.toLowerCase()}</button>
            <button type="button" className="text-button" onClick={() => setConfirm(null)}>Back</button>
          </div>
          : <div className="actions">
            <button disabled={busy} onClick={() => decide(item, 'DISMISS')}>Dismiss</button>
            <button type="button" className="text-button" disabled={busy}
              onClick={() => setConfirm({ id: item.id })}>{label}…</button>
          </div>}
      </li>;
    })}</ul>
  </section>;
}
