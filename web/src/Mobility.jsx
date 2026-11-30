import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';

/** Arrival and departure dates and interests from the approved categories (#14). */
export default function Mobility({ token, profile, onSaved, onCancel, onExpire }) {
  const [categories, setCategories] = useState([]);
  const [dateError, setDateError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const firstTime = !profile.arrivalDate || !profile.departureDate;

  // Reads the latest onExpire without reloading the categories whenever the parent re-renders.
  const loadFailed = useEffectEvent(err => { if (err.status === 401) onExpire(); else setError(err.message); });
  useEffect(() => {
    let current = true;
    request('/categories', { token }).then(
      list => { if (current) setCategories(list.filter(category => category.approved)); },
      err => { if (current) loadFailed(err); });
    return () => { current = false; };
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const arrivalDate = fields.get('arrivalDate');
    const departureDate = fields.get('departureDate');
    setError('');
    setDateError('');
    // ISO dates compare correctly as strings; the API also checks this and the 12-month limit.
    if (departureDate <= arrivalDate) {
      setDateError('Your departure date must be after your arrival date.');
      return;
    }
    setBusy(true);
    try {
      onSaved(await request('/me', { method: 'PATCH', token,
        data: { arrivalDate, departureDate, interests: fields.getAll('interests') } }));
    } catch (err) {
      if (err.status === 401) onExpire();
      else if (err.code === 'INVALID_MOBILITY_DATES') setDateError(err.message);
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const describedBy = dateError ? 'date-error' : undefined;
  return <main className="login"><section>
    <h1>{firstTime ? 'When are you here?' : 'Your stay'}</h1>
    <p>Your dates and interests help us show events that fit your stay.</p>
    <form onSubmit={submit}>
      <label>Arrival date
        <input name="arrivalDate" type="date" required defaultValue={profile.arrivalDate ?? ''}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={describedBy} />
      </label>
      <label>Departure date
        <input name="departureDate" type="date" required defaultValue={profile.departureDate ?? ''}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={describedBy} />
      </label>
      {dateError && <p id="date-error" role="alert">{dateError}</p>}
      <fieldset className="interests">
        <legend>Interests (optional)</legend>
        {categories.map(category => <label key={category.id} className="check">
          <input type="checkbox" name="interests" value={category.id}
            defaultChecked={profile.interests?.includes(category.id)} />{category.name}
        </label>)}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {onCancel && <button type="button" className="text-button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  </section></main>;
}
