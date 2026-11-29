import React, { useState } from 'react';
import { request } from './api.js';

export default function Login({ onLogin, notice }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const login = await request('/auth/login', { method: 'POST', data: {
        email: fields.get('email').trim(), password: fields.get('password')
      } });
      onLogin(login.token);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="login"><section>
    <h1>Find your next event.</h1>
    <p>Sign in with your university account to see what’s on and let organisers know you’re going.</p>
    <form onSubmit={submit}>
      <label>University email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {(error || notice) && <p role="alert">{error || notice}</p>}
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </section></main>;
}
