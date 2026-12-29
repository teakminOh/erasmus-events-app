import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import { countryName, languageName } from './erasmus.js';
import HiForm from './HiForm.jsx';
import Icon from './Icon.jsx';
import ReportForm from './ReportForm.jsx';

const STEP = 4000;
const ARRIVAL = { SAME_DAY: 'Same arrival day as you', SAME_WEEK: 'Arrival within a week of yours',
  SAME_MONTH: 'Arrival within a month of yours' };
const list = new Intl.ListFormat('en');

/** What others see, in the words used wherever a student turns it on. */
export const VISIBLE_TO_OTHERS = 'They see your first name, photo, home country, languages, roughly when you arrived, '
  + 'and interests you have in common. You can turn it off at any time under “Edit my stay”.';

/**
 * Students who arrived around the same time (F26), best matches first. Opt-in: until the student turns it on, it
 * only explains what others would see.
 */
export default function People({ token, user, onProfile, onExpire, onReport, onSent }) {
  const [items, setItems] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [greeting, setGreeting] = useState(null); // { person, invite }
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loaded = useEffectEvent((result, err) => {
    if (result) setItems(result.items);
    else if (err.status === 401) onExpire();
    // Only the hosted API (PostgreSQL) has the endpoint; without it there is nothing to show.
    else if (err.status !== 404) setError('The people around you aren’t available right now. Try again later.');
  });
  useEffect(() => {
    let current = true;
    request('/me/people', { token }).then(result => { if (current) loaded(result); },
      err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token, user.discoverable]);

  async function join() {
    setBusy(true);
    setError('');
    try { onProfile(await request('/me', { method: 'PATCH', token, data: { discoverable: true } })); }
    catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }

  if (!items && !error) return null;
  return <section className="meet around" aria-labelledby="people-around-title">
    <h2 id="people-around-title">Around the same time as you</h2>
    {error && <p role="alert">{error}</p>}
    {items && !user.discoverable && <>
      <p>Meet students who arrived when you did. You see them once they can see you.</p>
      <p className="notice">{VISIBLE_TO_OTHERS}</p>
      <button type="button" disabled={busy} onClick={join}><Icon name="people" />Show me and see who’s here</button>
    </>}
    {items && user.discoverable && (items.length === 0
      ? <p>Nobody else has turned this on yet. New students show up here as they arrive.</p>
      : <Carousel items={items} token={token} onReport={person => { setGreeting(null); setReporting(person); }}
        onHi={(person, invite) => { setReporting(null); setSent(''); setGreeting({ person, invite }); }} />)}
    <p role="status">{sent}</p>
    {greeting && <HiForm key={greeting.person.id + greeting.invite} person={greeting.person} invite={greeting.invite} token={token}
      onExpire={onExpire} onClose={() => setGreeting(null)} onSent={result => {
        // They move to the friends section: waiting for an answer, or already a friend if they had said hi first.
        setItems(previous => previous.filter(item => item.id !== greeting.person.id));
        const name = greeting.person.firstName;
        setSent(result.friends
          ? `${name} had already said hi, so you’re friends now. Your message wasn’t sent: write to ${name} from “Your friends”.`
          : `Sent! You’ll be friends as soon as ${name} accepts.`);
        setGreeting(null);
        onSent?.();
      }} />}
    {reporting && <ReportForm key={reporting.id} person={reporting} onClose={() => setReporting(null)}
      onSend={async data => {
        const result = await onReport(data);
        // Someone you reported is no longer shown to you.
        setItems(previous => previous.filter(item => item.id !== reporting.id));
        return result;
      }} />}
  </section>;
}

/**
 * Moves one person at a time. It stops while the pointer or the keyboard is on it, for good once the student moves
 * or pauses it, and never starts for students who asked their device for less motion (WCAG 2.2.2).
 */
function Carousel({ items, token, onReport, onHi }) {
  const track = useRef(null);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [held, setHeld] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const measure = () => setOverflows(track.current.scrollWidth > track.current.clientWidth + 1);
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [items.length]);

  function move(direction) {
    const row = track.current;
    const end = row.scrollWidth - row.clientWidth;
    const card = row.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(row).columnGap || 0);
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (direction > 0 && row.scrollLeft >= end - 2) row.scrollTo({ left: 0, behavior });
    else if (direction < 0 && row.scrollLeft <= 2) row.scrollTo({ left: end, behavior });
    else row.scrollBy({ left: direction * card, behavior });
  }

  const running = playing && !held && overflows;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => move(1), STEP);
    return () => clearInterval(timer);
  }, [running]);

  function step(direction) { setPlaying(false); move(direction); }

  return <div className="carousel" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
    onFocus={() => setHeld(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}>
    <ul ref={track} className="people-row" onPointerDown={() => setPlaying(false)} onWheel={() => setPlaying(false)}>
      {items.map(person => <li key={person.id} className={person.greatMatch ? 'person great' : 'person'}>
        <Avatar token={token} id={person.id} name={person.firstName} hasPhoto={person.hasPhoto} />
        <strong>{person.firstName}</strong>
        {person.greatMatch && <span className="pill match"><Icon name="sparkle" size={14} />Great match</span>}
        {person.sharedInterests.length > 0 && <span className="shared">You both like {list.format(person.sharedInterests)}</span>}
        {person.homeCountry && <span className="meta"><Icon name="pin" size={16} />{countryName(person.homeCountry)}</span>}
        {person.languages.length > 0 && <span className="speaks">Speaks {list.format(person.languages.map(languageName))}</span>}
        <span className="speaks">{ARRIVAL[person.arrival]}</span>
        <span className="person-actions">
          <button type="button" onClick={() => onHi(person, false)} aria-label={'Say hi to ' + person.firstName}>Say hi</button>
          <button type="button" className="secondary" onClick={() => onHi(person, true)}
            aria-label={'Invite ' + person.firstName + ' to an event'}>Invite</button>
        </span>
        <button type="button" className="text-button hide" onClick={() => onReport(person)}
          aria-label={'Report ' + person.firstName}>Report</button>
      </li>)}
    </ul>
    {overflows && <div className="carousel-controls">
      <button type="button" className="secondary" onClick={() => step(-1)} aria-label="Previous person">
        <Icon name="previous" /></button>
      <button type="button" className="secondary" onClick={() => setPlaying(!playing)}
        aria-label={playing ? 'Stop moving' : 'Move by itself'}><Icon name={playing ? 'pause' : 'play'} /></button>
      <button type="button" className="secondary" onClick={() => step(1)} aria-label="Next person">
        <Icon name="next" /></button>
    </div>}
  </div>;
}
