import React, { useState } from 'react';
import { request } from './api.js';

const ACTIONS = {
  history: { path: '/me/history', ask: 'Clear my history…', yes: 'Yes, clear my history',
    warning: 'Events you hid and events that have ended are forgotten, so “For you” and “Surprise me” start again. '
      + 'Events still to come stay joined.' },
  account: { path: '/me', ask: 'Delete my account…', yes: 'Yes, delete my account',
    warning: 'Your name, email, stay and interests are deleted, and you leave every event. Plans and events you '
      + 'posted are cancelled and the people going are told. This can’t be undone.' },
};

/** #16 (GDPR): the student clears their history (rule 17) or deletes their account (rule 18). Both ask first. */
export default function YourData({ token, onExpire, onDeleted }) {
  const [asking, setAsking] = useState(null); // 'history' or 'account'
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function run(name) {
    setBusy(true);
    setError('');
    try {
      await request(ACTIONS[name].path, { method: 'DELETE', token });
      setAsking(null);
      if (name === 'account') onDeleted();
      else setDone('Your history is cleared.');
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  return <section className="your-data" aria-labelledby="your-data-title">
    <h2 id="your-data-title">Your data</h2>
    {asking
      ? <div role="group" aria-labelledby="your-data-warning">
        <p id="your-data-warning">{ACTIONS[asking].warning}</p>
        <div className="actions">
          <button type="button" className="danger" disabled={busy} onClick={() => run(asking)}>{ACTIONS[asking].yes}</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setAsking(null)}>Back</button>
        </div>
      </div>
      : <div className="actions">
        {Object.entries(ACTIONS).map(([name, action]) => <button key={name} type="button" className="secondary"
          onClick={() => { setDone(''); setError(''); setAsking(name); }}>{action.ask}</button>)}
      </div>}
    {done && <p role="status">{done}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
