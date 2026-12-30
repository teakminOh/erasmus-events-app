// Feed filters (F5, #34): kept in the page URL so a filtered feed can be reloaded or shared,
// and translated to the API's GET /events parameters.

// friends: only where the student's friends go (F9).
// kind: '' (both), 'PLAN' or 'OFFICIAL' (F20). stay: only events during the student's stay (F24).
// view: '' groups the feed by category, 'date' by day. It is kept in the URL but is not a filter.
export const NO_FILTERS = { categories: [], q: '', place: '', from: '', to: '', free: false, kind: '', stay: false, friends: false, view: '' };
const KINDS = ['PLAN', 'OFFICIAL'];

export function fromSearch(search) {
  const params = new URLSearchParams(search);
  return {
    categories: params.getAll('category'),
    q: params.get('q') ?? '',
    place: params.get('place') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    free: params.get('free') === '1',
    kind: KINDS.includes(params.get('kind')) ? params.get('kind') : '',
    stay: params.get('stay') === '1',
    friends: params.get('friends') === '1',
    view: params.get('view') === 'date' ? 'date' : ''
  };
}

export function toSearch(filters) {
  const params = new URLSearchParams();
  filters.categories.forEach(id => params.append('category', id));
  if (filters.q) params.set('q', filters.q);
  if (filters.place) params.set('place', filters.place);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.free) params.set('free', '1');
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.stay) params.set('stay', '1');
  if (filters.friends) params.set('friends', '1');
  if (filters.view) params.set('view', filters.view);
  const text = params.toString();
  return text ? '?' + text : '';
}

/** Query string for GET /events. Dates are whole local days; "free only" means a maximum price of 0. */
export function toApiQuery(filters, cursor) {
  const params = new URLSearchParams();
  filters.categories.forEach(id => params.append('category', id));
  if (filters.q) params.set('q', filters.q);
  if (filters.place) params.set('place', filters.place);
  if (filters.from) params.set('from', new Date(filters.from + 'T00:00:00').toISOString());
  if (filters.to) params.set('to', new Date(filters.to + 'T23:59:59.999').toISOString());
  if (filters.free) params.set('maxPrice', '0');
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.stay) params.set('duringMyStay', 'true');
  if (filters.friends) params.set('friendsGoing', 'true');
  if (cursor) params.set('cursor', cursor);
  const text = params.toString();
  return text ? '?' + text : '';
}

/** The dates of the quick filters, as the date fields write them. On a Sunday the weekend began yesterday. */
export function quickDates(now = new Date()) {
  const day = offset => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
  };
  const saturday = now.getDay() === 0 ? -1 : 6 - now.getDay();
  return { today: { from: day(0), to: day(0) }, weekend: { from: day(saturday), to: day(saturday + 1) } };
}

export function hasFilters(filters) {
  return toSearch({ ...filters, view: '' }) !== '';
}
