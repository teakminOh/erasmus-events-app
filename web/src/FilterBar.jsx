import React, { useEffect, useEffectEvent, useState } from 'react';
import { hasFilters, quickDates, toSearch } from './filters.js';

const PAUSE = 300; // milliseconds without a key before it searches

/**
 * Search box and filters for the feed (F5). The events follow every change: a tap at once, typing after a short pause.
 * Only approved categories are offered (rule 10). Students can also show only plans or official events (F20), only what
 * happens during their stay (F24) and only where their friends go (F9).
 */
export default function FilterBar({ filters, categories, onApply, onClear, hasStay = false, student = false }) {
  // What the fields show. It can be ahead of `filters` while the student types.
  const [draft, setDraft] = useState(filters);
  const [typed, setTyped] = useState(0); // changes with every key, 0 when there is nothing left to search for
  const [dateError, setDateError] = useState('');
  // On a phone the detailed filters start folded, so the events are closer to the top. Wider screens always show them.
  const [open, setOpen] = useState(() => hasFilters(filters));

  // Filters changed elsewhere, such as "Clear filters" or the browser's back button. A space the student has just typed
  // is not part of the search, so it must not disappear from the field.
  const current = toSearch({ ...filters, view: '' });
  const [followed, setFollowed] = useState(current);
  if (current !== followed) {
    setFollowed(current);
    setTyped(0);
    setDateError('');
    const keep = name => draft[name].trim() === filters[name] ? draft[name] : filters[name];
    setDraft({ ...filters, q: keep('q'), place: keep('place') });
  }

  function apply(next) {
    setDraft(next);
    setTyped(0);
    // A year that is still being typed, such as 0002, is not a date to search for yet.
    if ([next.from, next.to].some(date => date && date < '2000')) return;
    if (next.from && next.to && next.to < next.from) {
      setDateError('The “to” date must be on or after the “from” date.');
      return;
    }
    setDateError('');
    onApply({ ...next, q: next.q.trim(), place: next.place.trim(), view: filters.view });
  }
  const change = values => apply({ ...draft, ...values });
  const type = ({ target }) => {
    setDraft({ ...draft, [target.name]: target.value });
    setTyped(previous => previous + 1);
  };
  const settled = useEffectEvent(() => apply(draft));
  useEffect(() => {
    if (!typed) return undefined;
    const timer = setTimeout(() => settled(), PAUSE);
    return () => clearTimeout(timer);
  }, [typed]);

  const { today, weekend } = quickDates();
  const isOn = dates => draft.from === dates.from && draft.to === dates.to;
  const dates = chosen => change(isOn(chosen) ? { from: '', to: '' } : chosen);
  const chips = [
    { label: 'Today', on: isOn(today), pick: () => dates(today) },
    { label: 'This weekend', on: isOn(weekend), pick: () => dates(weekend) },
    { label: 'Free', on: draft.free, pick: () => change({ free: !draft.free }) },
    student && { label: 'Friends going', on: draft.friends, pick: () => change({ friends: !draft.friends }) },
    { label: 'Student plans', on: draft.kind === 'PLAN', pick: () => change({ kind: draft.kind === 'PLAN' ? '' : 'PLAN' }) }
  ].filter(Boolean);
  const dateProps = { type: 'date', onChange: type, 'aria-invalid': dateError ? 'true' : undefined,
    'aria-describedby': dateError ? 'filter-date-error' : undefined };

  return <form role="search" aria-label="Search and filter events" className="filters"
    onSubmit={event => { event.preventDefault(); apply(draft); }}>
    <div className="filter-search">
      <label>Search<input name="q" type="search" maxLength={100} value={draft.q} onChange={type}
        placeholder="Title or description" /></label>
      <button>Show events</button>
      <button type="button" className="text-button filters-toggle" aria-expanded={open} aria-controls="more-filters"
        onClick={() => setOpen(!open)}>{open ? 'Fewer filters' : 'More filters'}</button>
    </div>
    <div className="quick-filters" role="group" aria-label="Quick filters">{chips.map(({ label, on, pick }) =>
      <button key={label} type="button" className={on ? undefined : 'secondary'} aria-pressed={on} onClick={pick}>{label}</button>)}</div>
    <div id="more-filters" className={open ? 'more-filters' : 'more-filters folded'}>
      <div className="filter-fields">
        <label>Place<input name="place" maxLength={100} value={draft.place} onChange={type} placeholder="Any place" /></label>
        <label>From<input name="from" value={draft.from} {...dateProps} /></label>
        <label>To<input name="to" value={draft.to} {...dateProps} /></label>
        <label>Show<select value={draft.kind} onChange={({ target }) => change({ kind: target.value })}>
          <option value="">Plans and events</option>
          <option value="PLAN">Plans by students</option>
          <option value="OFFICIAL">Official events</option>
        </select></label>
      </div>
      <div className="filter-chips">
        {categories.length > 0 && <fieldset>
          <legend>Categories</legend>
          <div className="chips">{categories.map(({ id, name }) => <label key={id} className="check">
            <input type="checkbox" checked={draft.categories.includes(id)} onChange={({ target }) => change({
              categories: target.checked ? [...draft.categories, id] : draft.categories.filter(other => other !== id) })} />{name}
          </label>)}</div>
        </fieldset>}
        <label className="check free"><input type="checkbox" checked={draft.free}
          onChange={({ target }) => change({ free: target.checked })} />Free events only</label>
        {hasStay && <label className="check free"><input type="checkbox" checked={draft.stay}
          onChange={({ target }) => change({ stay: target.checked })} />Only during my stay</label>}
      </div>
    </div>
    {dateError && <p id="filter-date-error" role="alert">{dateError}</p>}
    {hasFilters(filters) && <div className="actions">
      <button type="button" className="text-button" onClick={onClear}>Clear filters</button>
    </div>}
  </form>;
}
