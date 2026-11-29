import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { request } from './api.js';
import './style.css';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const price = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });
// Checked when the event is fetched, not while rendering, so render stays pure.
const withEnded = event => ({ ...event, ended: Date.parse(event.endsAt) <= Date.now() });

function Login({ onLogin, notice }) {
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

function Feed({ token, onExpire }) {
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(null);

  async function run(action) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    const api = (path, options) => request(path, { ...options, token, signal: controller.signal });
    try { await action(api); }
    catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  function load(cursor) {
    run(async api => {
      setFailed(!cursor);
      const result = await api('/events' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
      setItems(previous => cursor ? [...previous, ...result.items] : result.items);
      setNext(result.nextCursor);
      setFailed(false);
    });
  }
  // First page: state is only set once the request settles, and onExpire is read without re-running the effect.
  const showFirstPage = useEffectEvent((controller, result, err) => {
    if (controller.signal.aborted) return;
    setBusy(false);
    if (result) {
      setItems(result.items);
      setNext(result.nextCursor);
      return;
    }
    setFailed(true);
    if (err.status === 401) onExpire();
    else setError(err.message);
  });
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    request('/events', { token, signal: controller.signal })
      .then(result => showFirstPage(controller, result), err => showFirstPage(controller, null, err));
    return () => controller.abort();
  }, [token]);

  function update(item) {
    setDetail(withEnded(item));
    setItems(previous => previous.map(old => old.id === item.id ? item : old));
  }
  function toggle() {
    run(async api => {
      try {
        update(await api('/events/' + detail.id + '/subscription', { method: detail.subscribed ? 'DELETE' : 'PUT' }));
      } catch (err) {
        if (err.status === 409) update(await api('/events/' + detail.id));
        throw err;
      }
    });
  }
  const feedback = error && <p role="alert">{error}</p>;
  if (detail) return <main>
    <button className="link" disabled={busy} onClick={() => {setDetail(null); load(null);}}>← All events</button>
    <div className="category">{detail.category.name}</div><h1>{detail.title}</h1>
    <p>{detail.description}</p>
    <dl><dt>When</dt><dd>{date.format(new Date(detail.startsAt))} – {date.format(new Date(detail.endsAt))}</dd>
      <dt>Where</dt><dd>{detail.place.name} {detail.place.address}</dd>
      <dt>Price</dt><dd>{Number(detail.price) ? price.format(detail.price) : 'Free'}</dd>
    </dl>
    <p aria-live="polite">{detail.goingCount} going</p>
    <button disabled={busy || (!detail.subscribed && (detail.status !== 'PUBLISHED' || detail.ended))} onClick={toggle}>
      {detail.subscribed ? 'Not going anymore' : 'I’m going'}</button>
    {feedback}
  </main>;
  return <main><h1>Upcoming events</h1>
    {feedback}{failed && !busy && <button onClick={() => load(null)}>Try again</button>}
    <ul className="events">{items.map(item => <li key={item.id}>
      <button className="event" disabled={busy} onClick={() => run(async api => update(await api('/events/' + item.id)))}>
        <span className="category">{item.category.name}</span><strong>{item.title}</strong>
        <span>{date.format(new Date(item.startsAt))} · {item.place.name}</span>
        <span>{item.subscribed ? 'You’re going · ' : ''}{item.goingCount} going</span>
      </button></li>)}</ul>
    {busy && <p role="status">Loading events…</p>}
    {!busy && !failed && items.length === 0 && <p>No upcoming events yet.</p>}
    {next && <button disabled={busy} onClick={() => load(next)}>Load more events</button>}
  </main>;
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('events-token'));
  const [notice, setNotice] = useState('');
  function logout(message = '') {
    sessionStorage.removeItem('events-token');
    setToken(null);
    setNotice(message);
  }
  return <><header><span>Erasmus Events</span>{token && <button className="signout" onClick={() => logout()}>Sign out</button>}</header>
    {token ? <Feed token={token} onExpire={() => logout('Your session expired. Sign in again.')} /> :
      <Login notice={notice} onLogin={value => {sessionStorage.setItem('events-token', value); setToken(value); setNotice('');}} />}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
