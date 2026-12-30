export const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// Short parts for the date badge on event cards.
export const month = new Intl.DateTimeFormat(undefined, { month: 'short' });
export const day = new Intl.DateTimeFormat(undefined, { day: 'numeric' });
// "Mon 7 Dec, 19:30". The year is shown only when it isn't this year.
// Made once, because building a formatter for every card is slow on phones.
const thisYear = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit',
  minute: '2-digit' });
const withYear = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit',
  minute: '2-digit', year: 'numeric' });
const dayAndTime = (dates, now) => dates.every(d => d.getFullYear() === now.getFullYear()) ? thisYear : withYear;
export const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** When an event happens, without repeating the date when it ends the same day: "Mon 7 Dec, 19:30 – 22:30". */
export function when(startsAt, endsAt, now = new Date()) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const format = dayAndTime([start, end], now);
  // Older browsers (Safari before 14.1) have no formatRange, and some refuse an end before the start.
  try { if (format.formatRange) return format.formatRange(start, end); } catch { /* shown in full below */ }
  return format.format(start) + ' – ' + format.format(end);
}

/** The start on a card: "Today, 19:30", "Tomorrow, 10:00" or "Mon 14 Dec, 18:30", so newcomers see what's on soon. */
export function startLabel(startsAt, now = new Date()) {
  const start = new Date(startsAt);
  const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today, ' + time.format(start);
  if (days === 1) return 'Tomorrow, ' + time.format(start);
  return dayAndTime([start], now).format(start);
}

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const dayAndMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });
const shortDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** The day of a message: "Today", "Yesterday", "Monday" within a week, or "7 December". */
export function dayLabel(sentAt, short = false, now = new Date()) {
  const sent = new Date(sentAt);
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(sent).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return weekday.format(sent);
  return (short ? shortDay : dayAndMonth).format(sent);
}
export const price = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' });

// Checked when the event is fetched, not while rendering, so render stays pure.
export const withEnded = event => ({ ...event, ended: Date.parse(event.endsAt) <= Date.now() });

// Places (F21): "3 going" with no limit, "3/4 going · 1 left" or "4/4 going · Full".
export function places(event) {
  if (event.capacity == null) return `${event.goingCount} going`;
  return `${event.goingCount}/${event.capacity} going · ${event.placesLeft > 0 ? event.placesLeft + ' left' : 'Full'}`;
}

/** F9: "Ana is going", "Ana and Ben are going", "Ana, Ben and 2 more friends are going". "For you" says the same. */
export function friendsGoing({ friendsGoing: names = [] }) {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0] + ' is going';
  const more = names.length - 2;
  if (more === 0) return names[0] + ' and ' + names[1] + ' are going';
  return `${names[0]}, ${names[1]} and ${more} more friend${more === 1 ? '' : 's'} are going`;
}
