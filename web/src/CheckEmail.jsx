import React, { useState } from 'react';
import { request } from './api.js';

/** Shown after sign-up: the student confirms the address through the emailed link (#13). */
export default function CheckEmail({ email, onSignIn }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true);
    setStatus('');
    setError('');
    try {
      await request('/auth/resend-verification', { method: 'POST', data: { email } });
      // The API answers the same for every address and also when it sent one less than a minute ago, so we don't claim
      // that an email was sent.
      setStatus('If your account still needs confirming and your last link is more than a minute old, a new link is on its way.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <main className="login"><section>
    <h1>Check your email.</h1>
    <p>We sent a confirmation link to <strong>{email}</strong>. It works for 30 minutes.</p>
    <p>No email? Check your spam folder, or ask for a new link (at most one a minute).</p>
    <p aria-live="polite">{status}</p>
    {error && <p role="alert">{error}</p>}
    <div className="actions">
      <button onClick={resend} disabled={busy}>{busy ? 'Sending…' : 'Resend link'}</button>
      <button type="button" className="text-button" onClick={onSignIn}>Back to sign in</button>
    </div>
  </section></main>;
}
