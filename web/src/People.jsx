import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import { countryName, languageName } from './erasmus.js';
import HiForm from './HiForm.jsx';
import Icon from './Icon.jsx';
import { promptText, PROMPTS } from './prompts.js';
import ReportForm from './ReportForm.jsx';

const STEP = 6000; // long enough to look at everyone on the page
const CARD = 208; // the narrowest card, in pixels
const ARRIVAL = { SAME_DAY: 'Same arrival day as you', SAME_WEEK: 'Arrival within a week of yours',
  SAME_MONTH: 'Arrival within a month of yours' };
const list = new Intl.ListFormat('en');

/** What others see, in the words used wherever a student turns it on. */
export const VISIBLE_TO_OTHERS = 'They see your first name, photo, home country, languages, your short answers, '
  + 'roughly when you arrived, and interests you have in common. You can turn it off at any time under “Edit my stay”.';

/**
 * Students who arrived around the same time (F26), best matches first. Opt-in: until the student turns it on, it
 * only explains what others would see. `contacts` are the newest friends and sent requests, from GET /friends.
 */
export default function People({ token, user, contacts, onProfile, onExpire, onReport, onSent }) {
  const [items, setItems] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [greeting, setGreeting] = useState(null); // { person, invite, prompt }
  const [sent, setSent] = useState(null); // { text, id, list: 'friends' | 'sent', contacts }: who a hi was sent to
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

  // The news about a hi goes once the lists have changed and no longer say the same.
  const sentHolds = sent && (contacts === sent.contacts || contacts?.[sent.list].some(person => person.id === sent.id));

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
      : <Carousel items={items} token={token} paused={Boolean(greeting || reporting)}
        onReport={person => { setGreeting(null); setReporting(person); }}
        onHi={(person, invite, prompt) => { setReporting(null); setSent(null); setGreeting({ person, invite, prompt }); }} />)}
    <p role="status">{sentHolds && sent.text}</p>
    {greeting && <HiForm key={greeting.person.id + greeting.invite + greeting.prompt?.prompt} person={greeting.person} invite={greeting.invite}
      prompt={greeting.prompt} token={token} onExpire={onExpire} onClose={() => setGreeting(null)} onSent={result => {
        // They move to the friends section: waiting for an answer, or already a friend if they had said hi first.
        setItems(previous => previous.filter(item => item.id !== greeting.person.id));
        const { id, firstName: name } = greeting.person;
        setSent({ id, contacts, list: result.friends ? 'friends' : 'sent', text: result.friends
          ? `${name} had already said hi, so you’re friends now. Your message is in your chat.`
          : `Sent! You’ll be friends as soon as ${name} accepts.` });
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
 * Shows as many whole cards as fit and moves by that many, so every move brings new people. It holds while the
 * pointer or the keyboard is on it or a form is open, stops for good once it is touched (a finger can't hover), and
 * never starts for students who asked their device for less motion (WCAG 2.2.2).
 */
function Carousel({ items, token, paused, onReport, onHi }) {
  const track = useRef(null);
  const page = useRef(0);
  const settled = useRef();
  const [size, setSize] = useState(1); // cards on a page
  const [moves, setMoves] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [held, setHeld] = useState(false);
  const pages = Math.ceil(items.length / size);

  // Also runs when the feed is shown again after an event's page. While hidden it has no width.
  useEffect(() => {
    const row = track.current;
    const observer = new ResizeObserver(() => {
      if (!row.clientWidth) return;
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      setSize(Math.max(1, Math.floor((row.clientWidth + gap) / (CARD + gap))));
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(settled.current), []);

  function move(direction) {
    const row = track.current;
    if (!row.clientWidth) return; // the feed is hidden behind an event's page
    page.current = (page.current + direction + pages) % pages;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    row.scrollTo({ left: row.children[page.current * size].offsetLeft - row.children[0].offsetLeft, behavior });
  }
  // After a swipe, or a smaller list, the arrows continue from the page on the screen.
  function scrolled() {
    clearTimeout(settled.current);
    settled.current = setTimeout(() => {
      const row = track.current;
      page.current = Math.min(pages - 1, Math.round(row.scrollLeft / row.scrollWidth * pages));
    }, 150);
  }

  const next = useEffectEvent(() => move(1));
  const running = moves && !held && !paused && pages > 1;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => next(), STEP);
    return () => clearInterval(timer);
  }, [running]);

  return <div className="carousel" style={{ '--size': size }}
    onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
    onPointerDown={event => { if (event.pointerType !== 'mouse') setMoves(false); }}
    onFocus={() => setHeld(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}>
    {pages > 1 && <button type="button" className="secondary" onClick={() => move(-1)} aria-label="Previous people">
      <Icon name="previous" /></button>}
    <ul ref={track} className="people-row" onScroll={scrolled}>
      {items.map((person, index) => <li key={person.id}
        className={'person' + (person.greatMatch ? ' great' : '') + (index % size === 0 ? ' page-start' : '')}>
        <Avatar token={token} id={person.id} name={person.firstName} hasPhoto={person.hasPhoto} />
        <strong>{person.firstName}</strong>
        {person.greatMatch && <span className="pill match"><Icon name="sparkle" size={14} />Great match</span>}
        {person.sharedInterests.length > 0 && <span className="shared">You both like {list.format(person.sharedInterests)}</span>}
        {person.homeCountry && <span className="meta"><Icon name="pin" size={16} />{countryName(person.homeCountry)}</span>}
        {person.languages.length > 0 && <span className="speaks">Speaks {list.format(person.languages.map(languageName))}</span>}
        <span className="speaks">{ARRIVAL[person.arrival]}</span>
        {person.prompts?.map(item => <button key={item.prompt} type="button" className="prompt" onClick={() => onHi(person, false, item)}
          aria-label={`Reply to ${person.firstName}: ${promptText(item)}`}>
          <span>{PROMPTS[item.prompt]?.label}</span>{item.answer}</button>)}
        <span className="person-actions">
          <button type="button" onClick={() => onHi(person, false)} aria-label={'Say hi to ' + person.firstName}>Say hi</button>
          <button type="button" className="secondary" onClick={() => onHi(person, true)}
            aria-label={'Invite ' + person.firstName + ' to an event'}>Invite</button>
        </span>
        <button type="button" className="text-button hide" onClick={() => onReport(person)}
          aria-label={'Report ' + person.firstName}>Report</button>
      </li>)}
      {/* Fills the last page, so it doesn't repeat people from the page before. */}
      {Array.from({ length: pages * size - items.length }, (_, index) => <li key={index} className="filler" aria-hidden="true" />)}
    </ul>
    {pages > 1 && <button type="button" className="secondary" onClick={() => move(1)} aria-label="Next people">
      <Icon name="next" /></button>}
  </div>;
}
