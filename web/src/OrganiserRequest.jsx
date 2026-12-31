import React, { useEffect, useEffectEvent, useState } from 'react';
import { reach, request } from './api.js';
import { date } from './format.js';

const MAX_BYTES = 5 * 1024 * 1024; // the id-cards bucket accepts JPEG or PNG up to 5 MB
const TYPES = ['image/jpeg', 'image/png'];

/** Uploads the photo straight to private Storage with the short-lived signed URL from the Core API (ADR-011). */
async function uploadCard(url, file) {
  const body = new FormData();
  body.append('cacheControl', '3600');
  body.append('', file);
  const response = await reach(url, { method: 'PUT', body, headers: { 'x-upsert': 'true' } });
  if (!response.ok) throw new Error('The photo could not be uploaded. Try again.');
}

/** A student asks to become an organiser (F2, #22) and sees the status of their request. */
export default function OrganiserRequest({ token, onBack, onExpire }) {
  const [requests, setRequests] = useState(null);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false); // a new photo for a request no moderator has opened yet

  const loaded = useEffectEvent((result, err) => {
    if (result) setRequests(result);
    else if (err.status === 401) onExpire();
    else setError(err.message);
  });
  useEffect(() => {
    let current = true;
    request('/verification-requests/mine', { token })
      .then(result => { if (current) loaded(result); }, err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const file = event.currentTarget.elements.namedItem('idCard').files[0];
    setError('');
    if (!file || !file.size) return setFileError('Choose a photo of your ID card.');
    if (!TYPES.includes(file.type)) return setFileError('The photo must be a JPEG or PNG image.');
    if (file.size > MAX_BYTES) return setFileError('The photo must be 5 MB or smaller.');
    setFileError('');
    setBusy(true);
    try {
      const created = await request('/verification-requests', { method: 'POST', token,
        data: { organisationName: fields.get('organisationName').trim() } });
      await uploadCard(created.uploadUrl, file);
      setRequests(await request('/verification-requests/mine', { token }));
      setResending(false);
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const latest = requests?.[0];
  let status = null;
  const photoMissing = latest?.status === 'PENDING' && latest.hasPhoto === false; // its upload failed
  if (photoMissing) {
    status = <p className="banner">The photo of your ID card hasn’t reached us, so your request can’t be reviewed yet. Send it again.</p>;
  } else if (latest?.status === 'PENDING') {
    status = <p className="banner">Your request from {date.format(new Date(latest.submittedAt))} is being reviewed by a moderator.</p>;
  } else if (latest?.status === 'APPROVED') {
    status = <p className="banner"><strong>You’re a verified organiser.</strong> Sign out and sign in again to start publishing events.</p>;
  } else if (latest?.status === 'REJECTED') {
    status = <p className="banner cancelled"><strong>Your last request was not approved:</strong> {latest.rejectionReason}</p>;
  }
  // Until a moderator opens it, a pending request can get a new photo, for example after a failed upload.
  const canResend = latest?.status === 'PENDING' && !latest.reviewerId;
  const canApply = requests && (!latest || latest.status === 'REJECTED' || (canResend && (resending || photoMissing)));

  return <main className="login"><section>
    <button className="link" onClick={onBack}>← All events</button>
    <h1>Become an organiser</h1>
    <p>Verified organisers can publish events. A moderator checks your ID card first, so students know who is behind each event.</p>
    {!requests && !error && <p role="status">Loading…</p>}
    {status}
    {canResend && !resending && !photoMissing && <button type="button" className="text-button" onClick={() => setResending(true)}>
      Send a different photo</button>}
    {canApply && <form onSubmit={submit}>
      <label>Association or programme (optional)
        <input name="organisationName" maxLength={160} aria-describedby="organisation-hint"
          defaultValue={canResend ? latest.organisationName ?? '' : ''} />
      </label>
      <p id="organisation-hint" className="hint">For example Erasmus Student Network. Leave empty to publish as yourself.</p>
      <label>Photo of your ID card
        <input name="idCard" type="file" accept="image/jpeg,image/png" aria-required="true"
          aria-invalid={fileError ? 'true' : undefined} aria-describedby={fileError ? 'card-error card-hint' : 'card-hint'} />
      </label>
      <p id="card-hint" className="hint">JPEG or PNG, up to 5 MB.</p>
      {fileError && <p id="card-error" role="alert">{fileError}</p>}
      <section className="notice" aria-labelledby="card-privacy">
        <h2 id="card-privacy">Your ID card</h2>
        <p>Only the moderator who reviews your request can see it, and it is deleted as soon as they decide.
          We keep only the decision.</p>
      </section>
      <button disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </section></main>;
}
