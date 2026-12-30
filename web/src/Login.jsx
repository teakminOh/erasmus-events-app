import React, { useState } from 'react';
import { request } from './api.js';
import Icon from './Icon.jsx';

export default function Login({ onLogin, notice, onSignup, onResent, onForgot }) {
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
      const remember = fields.has('remember');
      const login = await request('/auth/login', { method: 'POST', data: { email, password: fields.get('password'), remember } });
      onLogin(login.token, remember);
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
  return <main className="login has-hero">
    <div className="hero">
      <span className="eyebrow"><Icon name="sparkle" size={16} />For Erasmus and exchange students</span>
      <h1>Find your next event.</h1>
      <p>Every event for international students in your host city, in one place instead of scattered group chats.</p>
      <ul>
        <li><Icon name="calendar" />Parties, trips, sports and culture</li>
        <li><Icon name="people" />See how many students are going</li>
        <li><Icon name="shield" />Only verified organisers publish</li>
      </ul>
    </div>
    <section>
    <h2>Sign in</h2>
    <p>Use your university account to see what’s on and let organisers know you’re going.</p>
    <form onSubmit={submit}>
      <label>University email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <label className="check"><input type="checkbox" name="remember" aria-describedby="remember-hint" />Keep me signed in</label>
      <p id="remember-hint" className="hint">For 30 days. Don’t use it on a shared computer.</p>
      {message && <p role="alert">{message}</p>}
      {unverified && !error && <button type="button" onClick={resend} disabled={busy}>Send a new link</button>}
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <p className="switch"><button type="button" className="text-button" onClick={onForgot}>Forgot your password?</button></p>
    <p className="switch">New here? <button type="button" className="text-button" onClick={onSignup}>Create an account</button></p>
  </section></main>;
}
