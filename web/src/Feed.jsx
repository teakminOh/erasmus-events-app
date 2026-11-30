import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { request } from './api.js';
import EventDetail from './EventDetail.jsx';
import { date, withEnded } from './format.js';

export default function Feed({ token, onExpire, onEditStay }) {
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

  if (detail) {
    return <EventDetail event={detail} busy={busy} error={error} onToggle={toggle}
      onBack={() => {setDetail(null); load(null);}} />;
  }
  return <main><div className="title-row"><h1>Upcoming events</h1>
    {onEditStay && <button type="button" className="text-button" onClick={onEditStay}>Edit my stay</button>}</div>
    {error && <p role="alert">{error}</p>}{failed && !busy && <button onClick={() => load(null)}>Try again</button>}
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
