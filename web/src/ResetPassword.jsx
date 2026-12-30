import React, { useState } from 'react';
import { request } from './api.js';

/** Opened from the emailed link: the student chooses a new password, once (F31). */
export default function ResetPassword({ token, onChanged, onAskAgain }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setError(null);
    try {
      await request('/auth/reset-password', { method: 'POST', data: { token, password } });
      onChanged();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  if (error?.code === 'INVALID_RESET_TOKEN') {
    return <main className="login"><section>
      <h1>This link didn’t work.</h1>
      <p role="alert">{error.message}</p>
      <button type="button" onClick={onAskAgain}>Send a new link</button>
    </section></main>;
  }
  return <main className="login"><section>
    <h1>Choose a new password.</h1>
    <p>You’ll be signed out on all your devices.</p>
    <form onSubmit={submit}>
      <label>New password
        <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
          aria-describedby="password-hint" />
      </label>
      <p id="password-hint" className="hint">At least 8 characters.</p>
      {error && <p role="alert">{error.message}</p>}
      <button disabled={busy}>{busy ? 'Saving…' : 'Save the new password'}</button>
    </form>
  </section></main>;
}
