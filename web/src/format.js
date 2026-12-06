export const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// Short parts for the date badge on event cards.
export const month = new Intl.DateTimeFormat(undefined, { month: 'short' });
export const day = new Intl.DateTimeFormat(undefined, { day: 'numeric' });
// "Mon 7 Dec, 19:30". The year is shown only when it isn't this year.
function dayAndTime(when, now) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit',
    minute: '2-digit', year: when.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** When an event happens, without repeating the date when it ends the same day: "Mon 7 Dec, 19:30 – 22:30". */
export function when(startsAt, endsAt, now = new Date()) {
  const start = new Date(startsAt);
  return dayAndTime(start, now).formatRange(start, new Date(endsAt));
}

/** The start on a card: "Today, 19:30", "Tomorrow, 10:00" or "Mon 14 Dec, 18:30", so newcomers see what's on soon. */
export function startLabel(startsAt, now = new Date()) {
  const start = new Date(startsAt);
  const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today, ' + time.format(start);
  if (days === 1) return 'Tomorrow, ' + time.format(start);
  return dayAndTime(start, now).format(start);
}
export const price = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });

// Checked when the event is fetched, not while rendering, so render stays pure.
export const withEnded = event => ({ ...event, ended: Date.parse(event.endsAt) <= Date.now() });

// Places (F21): "3 going" with no limit, "3/4 going · 1 left" or "4/4 going · Full".
export function places(event) {
  if (event.capacity == null) return `${event.goingCount} going`;
  return `${event.goingCount}/${event.capacity} going · ${event.placesLeft > 0 ? event.placesLeft + ' left' : 'Full'}`;
}
