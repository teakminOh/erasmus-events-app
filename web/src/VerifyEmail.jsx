import React, { useEffect, useState } from 'react';
import { request } from './api.js';

/** Opened from the emailed link: confirms the account once, then sends the student to sign in (#13). */
export default function VerifyEmail({ token, onVerified, onResent }) {
  const [state, setState] = useState('checking');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    request('/auth/verify-email', { method: 'POST', data: { token } })
      .then(() => { if (current) setState('verified'); },
        err => { if (current) { setError(err.message); setState('failed'); } });
    return () => { current = false; };
  }, [token]);

  async function resend(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email').trim();
    setBusy(true);
    try {
      await request('/auth/resend-verification', { method: 'POST', data: { email } });
      onResent(email);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (state === 'checking') {
    return <main className="login"><p role="status">Confirming your email…</p></main>;
  }
  if (state === 'verified') {
    return <main className="login"><section>
      <h1>Email confirmed.</h1>
      <p>Your account is ready. Sign in to add your mobility dates and interests.</p>
      <button onClick={onVerified}>Sign in</button>
    </section></main>;
  }
  return <main className="login"><section>
    <h1>This link didn’t work.</h1>
    <p role="alert">{error}</p>
    <form onSubmit={resend}>
      <label>University email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <button disabled={busy}>{busy ? 'Sending…' : 'Send a new link'}</button>
    </form>
  </section></main>;
}
