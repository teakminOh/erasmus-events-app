export const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// Short parts for the date badge on event cards.
export const month = new Intl.DateTimeFormat(undefined, { month: 'short' });
export const day = new Intl.DateTimeFormat(undefined, { day: 'numeric' });
export const price = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });

// Checked when the event is fetched, not while rendering, so render stays pure.
export const withEnded = event => ({ ...event, ended: Date.parse(event.endsAt) <= Date.now() });
