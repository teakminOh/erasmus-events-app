import React, { useState } from 'react';
import { request } from './api.js';

export default function Login({ onLogin, notice, onSignup, onResent }) {
  const [error, setError] = useState('');
  const [unverified, setUnverified] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get('email').trim();
    setBusy(true);
    setError('');
    setUnverified('');
    try {
      const login = await request('/auth/login', { method: 'POST', data: { email, password: fields.get('password') } });
      onLogin(login.token);
    } catch (err) {
      if (err.code === 'ACCOUNT_NOT_ACTIVE') setUnverified(email);
      else setError(err.message);
    }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try {
      await request('/auth/resend-verification', { method: 'POST', data: { email: unverified } });
      onResent(unverified);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const message = error || (unverified ? 'Confirm your email first: open the link we sent when you signed up.' : notice);
  return <main className="login"><section>
    <h1>Find your next event.</h1>
    <p>Sign in with your university account to see what’s on and let organisers know you’re going.</p>
    <form onSubmit={submit}>
      <label>University email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {message && <p role="alert">{message}</p>}
      {unverified && !error && <button type="button" onClick={resend} disabled={busy}>Send a new link</button>}
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <p>New here? <button type="button" className="text-button" onClick={onSignup}>Create an account</button></p>
  </section></main>;
}
