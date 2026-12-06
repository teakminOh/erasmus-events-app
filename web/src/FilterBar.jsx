import React, { useState } from 'react';
import { hasFilters } from './filters.js';

/**
 * Search box and filters for the feed (F5). Only approved categories are offered (rule 10). Students can also show
 * only plans or official events (F20) and only what happens during their stay (F24).
 */
export default function FilterBar({ filters, categories, busy, onApply, onClear, hasStay = false }) {
  const [dateError, setDateError] = useState('');
  // On a phone the detailed filters start folded, so the events are closer to the top. Wider screens always show them.
  const [open, setOpen] = useState(() => hasFilters(filters));

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = {
      categories: fields.getAll('category'),
      q: fields.get('q').trim(),
      place: fields.get('place').trim(),
      from: fields.get('from'),
      to: fields.get('to'),
      free: fields.get('free') === 'on',
      kind: fields.get('kind') ?? '',
      stay: fields.get('stay') === 'on',
      view: filters.view
    };
    if (next.from && next.to && next.to < next.from) {
      setDateError('The “to” date must be on or after the “from” date.');
      return;
    }
    setDateError('');
    onApply(next);
  }

  return <form role="search" aria-label="Search and filter events" className="filters" onSubmit={submit}>
    <div className="filter-search">
      <label>Search<input name="q" type="search" maxLength={100} defaultValue={filters.q}
        placeholder="Title or description" /></label>
      <button disabled={busy}>Show events</button>
      <button type="button" className="text-button filters-toggle" aria-expanded={open} aria-controls="more-filters"
        onClick={() => setOpen(!open)}>{open ? 'Fewer filters' : 'More filters'}</button>
    </div>
    <div id="more-filters" className={open ? 'more-filters' : 'more-filters folded'}>
      <div className="filter-fields">
        <label>Place<input name="place" maxLength={100} defaultValue={filters.place} placeholder="Any place" /></label>
        <label>From<input name="from" type="date" defaultValue={filters.from}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={dateError ? 'filter-date-error' : undefined} /></label>
        <label>To<input name="to" type="date" defaultValue={filters.to}
          aria-invalid={dateError ? 'true' : undefined} aria-describedby={dateError ? 'filter-date-error' : undefined} /></label>
        <label>Show<select name="kind" defaultValue={filters.kind}>
          <option value="">Plans and events</option>
          <option value="PLAN">Plans by students</option>
          <option value="OFFICIAL">Official events</option>
        </select></label>
      </div>
      <div className="filter-chips">
        {categories.length > 0 && <fieldset>
          <legend>Categories</legend>
          <div className="chips">{categories.map(category => <label key={category.id} className="check">
            <input type="checkbox" name="category" value={category.id}
              defaultChecked={filters.categories.includes(category.id)} />{category.name}
          </label>)}</div>
        </fieldset>}
        <label className="check free"><input type="checkbox" name="free" defaultChecked={filters.free} />Free events only</label>
        {hasStay && <label className="check free"><input type="checkbox" name="stay" defaultChecked={filters.stay} />
          Only during my stay</label>}
      </div>
    </div>
    {dateError && <p id="filter-date-error" role="alert">{dateError}</p>}
    {hasFilters(filters) && <div className="actions">
      <button type="button" className="text-button" onClick={onClear}>Clear filters</button>
    </div>}
  </form>;
}
