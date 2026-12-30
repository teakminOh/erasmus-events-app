import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import { countryName, languageName } from './erasmus.js';
import { startLabel } from './format.js';
import HiForm from './HiForm.jsx';
import People from './People.jsx';
import ReportForm from './ReportForm.jsx';

const list = new Intl.ListFormat('en');
const friendIds = data => data.friends.map(friend => friend.id).sort().join();
const about = person => [person.homeCountry && countryName(person.homeCountry),
  person.languages.length > 0 && 'speaks ' + list.format(person.languages.map(languageName))].filter(Boolean).join(' · ');

/**
 * The "People" screen (F8, F26, F27): who said hi or invited you comes first, then the people around you and your
 * friends. It looks for news whenever the student comes back to the page, and tells `onWaiting` how much of it waits
 * for an answer, for the number on the tab.
 */
export default function Social({ token, user, onProfile, onExpire, onReport, onEditStay, onOpen, onFriends = () => {},
  onWaiting = () => {}, changed = {}, hiddenIds = [] }) {
  const [data, setData] = useState(null);
  const [asked, setAsked] = useState(0);
  const [open, setOpen] = useState(null); // { kind: 'report' | 'invite' | 'remove', person }
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  const loaded = useEffectEvent((result, err) => {
    if (result) {
      setData(result);
      setLoadError('');
      // Also when the other person accepted or removed them meanwhile.
      if (data && friendIds(data) !== friendIds(result)) onFriends();
    }
    else if (err.status === 401) onExpire();
    // Only the hosted API (PostgreSQL) has the endpoint; without it there is nothing to show.
    else if (err.status !== 404) setLoadError('Your friends aren’t available right now. Try again later.');
  });
  useEffect(() => {
    let current = true;
    request('/friends', { token }).then(result => { if (current) loaded(result); },
      err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token, asked]);
  const reload = () => setAsked(previous => previous + 1);
  useEffect(() => {
    addEventListener('focus', reload);
    return () => removeEventListener('focus', reload);
  }, []);

  async function act(path, options, done) {
    setBusy(true);
    setError('');
    try {
      await request(path, { ...options, token });
      setStatus(done);
      setOpen(null);
    } catch (err) {
      if (err.status === 401) return onExpire();
      setError(err.message);
    } finally { setBusy(false); }
    // Also after an error: the other person may have changed something meanwhile.
    reload();
  }

  const report = open?.kind === 'report' && <ReportForm key={open.person.id} person={open.person}
    onClose={() => setOpen(null)} onSend={async body => {
      const result = await onReport(body);
      reload();
      return result;
    }} />;
  // An invite is answered by joining, which happens on the event's own page.
  const invites = (data?.invites ?? []).filter(item => !changed[item.event.id]?.subscribed
    && changed[item.event.id]?.myStatus !== 'WAITLISTED' && !hiddenIds.includes(item.event.id));
  const inInbox = open && (open.from === 'inbox');
  const waiting = data ? data.requests.length + invites.length : 0;
  const tellWaiting = useEffectEvent(count => onWaiting(count));
  useEffect(() => { tellWaiting(waiting); }, [waiting]);

  return <>
    <p role="status">{status}</p>
    {(error || loadError) && <p role="alert">{error || loadError}</p>}
    {(waiting > 0 || inInbox) && <section className="meet inbox" aria-labelledby="inbox-title">
      <h2 id="inbox-title">Waiting for you</h2>
      <ul className="contacts">
        {data.requests.map(person => <li key={person.id} className="contact">
          <Avatar token={token} id={person.id} name={person.firstName} hasPhoto={person.hasPhoto} />
          <div className="contact-text">
            <strong>{person.firstName} says hi</strong>
            {about(person) && <span className="speaks">{about(person)}</span>}
            {person.message && <p>“{person.message}”</p>}
            {person.event && !hiddenIds.includes(person.event.id) && <button type="button" className="link" onClick={() => onOpen(person.event.id)}>
              Invites you to {person.event.title} · {startLabel(person.event.startsAt)}</button>}
          </div>
          <div className="actions">
            <button type="button" disabled={busy} aria-label={'Accept ' + person.firstName}
              onClick={() => act('/friends/requests/' + person.id + '/accept', { method: 'POST' },
                `You and ${person.firstName} are friends now.`)}>Accept</button>
            <button type="button" className="secondary" disabled={busy} aria-label={'Decline ' + person.firstName}
              onClick={() => act('/friends/requests/' + person.id + '/decline', { method: 'POST' },
                `Declined. ${person.firstName} isn’t told.`)}>Decline</button>
            <button type="button" className="text-button" aria-label={'Report ' + person.firstName}
              onClick={() => setOpen({ kind: 'report', from: 'inbox', person })}>Report</button>
          </div>
        </li>)}
        {invites.map(item => <li key={item.fromId + item.event.id} className="contact">
          <Avatar token={token} id={item.fromId} name={item.firstName} hasPhoto={item.hasPhoto} />
          <div className="contact-text">
            <strong>{item.firstName} invites you to {item.event.title}</strong>
            <span>{startLabel(item.event.startsAt)}</span>
          </div>
          <div className="actions">
            <button type="button" aria-label={'See ' + item.event.title} onClick={() => onOpen(item.event.id)}>See it and join</button>
            <button type="button" className="text-button" disabled={busy} aria-label={'Dismiss the invite to ' + item.event.title}
              onClick={() => act(`/me/invites/${item.fromId}/${item.event.id}`, { method: 'DELETE' }, 'Invite dismissed.')}>
              Not now</button>
          </div>
        </li>)}
      </ul>
      {data.requests.length > 0 && <p className="waiting">Friends see which events the other is going to.</p>}
      {inInbox && report}
    </section>}

    <People token={token} user={user} onProfile={onProfile} onExpire={onExpire} onReport={onReport} onSent={reload} />

    {data && (data.friends.length > 0 || data.sent.length > 0 || (report && !inInbox)) && <section className="meet" aria-labelledby="friends-title">
      <h2 id="friends-title">Your friends</h2>
      {data.friends.length > 0 && <p className="waiting">You see which events they’re going to, and they see yours.</p>}
      <ul className="contacts">{data.friends.map(person => <li key={person.id} className="contact">
        <Avatar token={token} id={person.id} name={person.firstName} hasPhoto={person.hasPhoto} />
        <div className="contact-text">
          <strong>{person.firstName}</strong>
          {about(person) && <span className="speaks">{about(person)}</span>}
          {!person.instagram && !person.whatsapp && <span className="speaks">Hasn’t added Instagram or WhatsApp yet.</span>}
        </div>
        <div className="actions">
          {person.whatsapp && <a className="button" href={'https://wa.me/' + person.whatsapp.slice(1)} target="_blank"
            rel="noopener noreferrer" aria-label={'Write to ' + person.firstName + ' on WhatsApp'}>WhatsApp</a>}
          {person.instagram && <a className="button" href={'https://www.instagram.com/' + person.instagram + '/'} target="_blank"
            rel="noopener noreferrer" aria-label={person.firstName + ' on Instagram'}>Instagram</a>}
          <button type="button" className="secondary" aria-label={'Invite ' + person.firstName + ' to an event'}
            onClick={() => { setStatus(''); setOpen({ kind: 'invite', person }); }}>Invite</button>
          <button type="button" className="text-button" aria-label={'Remove ' + person.firstName}
            onClick={() => setOpen({ kind: 'remove', person })}>Remove</button>
          <button type="button" className="text-button" aria-label={'Report ' + person.firstName}
            onClick={() => setOpen({ kind: 'report', person })}>Report</button>
        </div>
      </li>)}</ul>
      {data.friends.length > 0 && !user.instagram && !user.whatsapp && onEditStay && <p className="waiting">Your friends can’t
        write to you yet. <button type="button" className="text-button" onClick={onEditStay}>Add Instagram or WhatsApp</button></p>}
      {data.sent.length > 0 && <p className="waiting">Waiting for an answer: {list.format(data.sent.map(person => person.firstName))}</p>}
      {open && !inInbox && report}
      {open?.kind === 'invite' && <HiForm key={open.person.id} friend person={open.person} token={token} onExpire={onExpire}
        onClose={() => setOpen(null)} onSent={() => { setStatus(`${open.person.firstName} will see your invite.`); setOpen(null); }} />}
      {open?.kind === 'remove' && <div className="manage"><p>Remove {open.person.firstName}? You both stop seeing each other’s
        Instagram, WhatsApp and events.</p>
        <div className="actions">
          <button type="button" className="danger" disabled={busy} onClick={() => act('/friends/' + open.person.id,
            { method: 'DELETE' }, `${open.person.firstName} is no longer in your friends.`)}>Yes, remove</button>
          <button type="button" className="text-button" onClick={() => setOpen(null)}>Keep</button>
        </div></div>}
    </section>}
  </>;
}
