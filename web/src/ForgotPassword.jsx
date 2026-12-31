import React, { useState } from 'react';
import { request } from './api.js';

/** Asks for a link to choose a new password (F31). The API answers the same with or without an account. */
export default function ForgotPassword({ onSignIn }) {
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email').trim();
    setBusy(true);
    setError('');
    try {
      await request('/auth/forgot-password', { method: 'POST', data: { email } });
      setSentTo(email);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const back = <button type="button" className="text-button" onClick={onSignIn}>Back to sign in</button>;
  if (sentTo) {
    return <main className="login"><section>
      <h1>Check your email.</h1>
      <p role="status">If there is an account for <strong>{sentTo}</strong>, a link to choose a new password is on its way.
        It works for 30 minutes.</p>
      <p>No email? Check your spam folder, and that this is the address you signed up with.</p>
      <div className="actions"><button type="button" onClick={() => setSentTo('')}>Try again</button>{back}</div>
    </section></main>;
  }
  return <main className="login"><section>
    <h1>Forgot your password?</h1>
    <p>We’ll email you a link to choose a new one.</p>
    <form onSubmit={submit}>
      <label>University email<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Sending…' : 'Send the link'}</button>
    </form>
    <p className="switch">{back}</p>
  </section></main>;
}
