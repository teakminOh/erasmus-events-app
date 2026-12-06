import React, { useState } from 'react';
import { request } from './api.js';

/** "Create account" form (#13). The API decides which university domains are accepted. */
export default function Signup({ onSent, onSignIn }) {
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get('email').trim();
    setBusy(true);
    setError('');
    setEmailError('');
    try {
      await request('/auth/signup', { method: 'POST', data: {
        name: fields.get('name').trim(), email, password: fields.get('password')
      } });
      onSent(email);
    } catch (err) {
      if (err.code === 'UNSUPPORTED_EMAIL_DOMAIN') setEmailError(err.message);
      else setError(err.message);
    } finally { setBusy(false); }
  }

  return <main className="login"><section>
    <h1>Create your account.</h1>
    <p>Use your host-university email. We’ll send you a link to confirm it.</p>
    <form onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" maxLength={100} required /></label>
      <label>University email
        <input name="email" type="email" autoComplete="email" maxLength={254} required
          aria-invalid={emailError ? 'true' : undefined} aria-describedby={emailError ? 'email-error' : undefined} />
      </label>
      {emailError && <p id="email-error" role="alert">{emailError}</p>}
      <label>Password
        <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
          aria-describedby="password-hint" />
      </label>
      <p id="password-hint" className="hint">At least 8 characters.</p>
      <section className="notice" aria-labelledby="privacy-title">
        <h2 id="privacy-title">Your data</h2>
        <p>We keep your name, university email, stay dates, interests, the events you join and, if you add them, your
          home country and languages, only to run this service. The host or organiser and the people going to the same plan
          or event see your first name and home country. Your account is deleted 30 days after your departure date, and you can ask for it to be deleted
          at any time. Our providers are Supabase, Render, Vercel and Resend; recommendations use Google Gemini
          without your name or email.</p>
      </section>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
    </form>
    <p className="switch">Already have an account? <button type="button" className="text-button" onClick={onSignIn}>Sign in</button></p>
  </section></main>;
}
