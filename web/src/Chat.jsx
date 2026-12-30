import React, { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import { suggestions, withNewest } from './chat.js';
import { dayLabel, startLabel, time } from './format.js';
import Icon from './Icon.jsx';
import { promptText } from './prompts.js';
import ReportForm from './ReportForm.jsx';
import { dropDraft, keepDraft, readDraft } from './session.js';
import usePolling from './usePolling.js';

const EVERY = 4000;
const EMPTY = { items: [], more: false };

/**
 * One chat (F28). New messages arrive by asking every few seconds while it is on the screen (ADR-021). A message is
 * shown at once and keeps its id until the API has it, so sending it again never makes a second one.
 */
export default function Chat({ token, userId, chat, active, onExpire: signOut, onReport, onOpen, onClose, onChanged }) {
  const [page, setPage] = useState(null);
  const [unsent, setUnsent] = useState([]); // { id, text, event, state: 'sending' | 'sent' | 'failed', reason }
  const [text, setText] = useState(() => readDraft(userId, chat.id));
  const [event, setEvent] = useState(null); // goes with the next message
  const [events, setEvents] = useState([]);
  const [picking, setPicking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState('');
  const [asked, setAsked] = useState(0);
  const log = useRef(null);
  const input = useRef(null);
  const read = useRef(null);
  const atEnd = useRef(true);
  const url = '/chats/' + encodeURIComponent(chat.id);
  // What the student was writing is still there after they sign in again.
  function onExpire(writing = text) {
    if (writing.trim()) keepDraft(userId, chat.id, writing);
    signOut();
  }
  useEffect(() => dropDraft(), []);

  usePolling(async isCurrent => {
    try {
      const result = await request(url + '/messages', { token });
      if (!isCurrent()) return;
      setPage(previous => withNewest(previous ?? EMPTY, result));
      setUnsent(previous => previous.filter(message => !result.items.some(item => item.id === message.id)));
      setError('');
      const theirs = result.items.findLast(message => !message.mine);
      if (theirs && theirs.id !== read.current) {
        read.current = theirs.id;
        await request(url + '/read', { method: 'POST', token, data: { messageId: theirs.id } });
        onChanged();
      }
    } catch (err) {
      if (!isCurrent()) return;
      if (err.status === 401) onExpire();
      else if (err.status === 404) { onChanged(); setError('This chat is no longer available.'); }
      else setError('New messages can’t be loaded right now. Trying again…');
    }
  }, { ms: EVERY, active, version: asked });

  // For the ideas and "Share an event". The chat works without them.
  useEffect(() => {
    let current = true;
    request('/events?limit=50', { token }).then(result => { if (current) setEvents(result.items); }, () => {});
    return () => { current = false; };
  }, [token]);

  const items = page?.items ?? [];
  const shown = [...items, ...unsent.filter(message => !items.some(item => item.id === message.id))
    .map(message => ({ ...message, mine: true }))];
  const newest = shown.at(-1)?.id;
  // The newest message stays in view, unless the student scrolled up to read older ones.
  useLayoutEffect(() => {
    if (active && atEnd.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [newest, active]);
  // On a computer the student can type right away. On a phone that would open the keyboard over the messages.
  const focusInput = useEffectEvent(() => { if (matchMedia('(min-width: 60rem)').matches) input.current?.focus(); });
  useEffect(() => { focusInput(); }, []);

  async function send(message) {
    atEnd.current = true;
    setUnsent(previous => [...previous.filter(item => item.id !== message.id), { ...message, state: 'sending' }]);
    const settle = change => setUnsent(previous => previous.map(item => item.id === message.id ? { ...item, ...change } : item));
    try {
      await request(url + '/messages', { method: 'POST', token,
        data: { id: message.id, text: message.text || null, eventId: message.event?.id ?? null } });
      settle({ state: 'sent' });
      setAsked(previous => previous + 1);
      onChanged();
    } catch (err) {
      if (err.status === 401) return onExpire(message.text);
      // Without a status the API was never reached.
      settle({ state: 'failed', reason: err.status === 404 ? `You can’t write to ${chat.firstName} any more.`
        : err.status ? err.message : 'Check your connection.' });
      if (err.status === 404) setAsked(previous => previous + 1);
    }
  }
  function submit(submitted) {
    submitted?.preventDefault();
    if (!text.trim() && !event) return;
    send({ id: crypto.randomUUID(), text: text.trim(), event });
    setText('');
    setEvent(null);
    setPicking(false);
    input.current?.focus();
  }
  function start(idea) {
    setText(idea.text);
    setEvent(idea.event ?? null);
    input.current?.focus();
  }
  async function loadEarlier() {
    const box = log.current;
    const fromEnd = box.scrollHeight - box.scrollTop;
    try {
      const older = await request(`${url}/messages?before=${items[0].id}`, { token });
      setPage(previous => ({ ...previous, items: [...older.items, ...previous.items], more: older.more }));
      requestAnimationFrame(() => { box.scrollTop = box.scrollHeight - fromEnd; }); // the same messages stay in view
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    }
  }

  const canWrite = page?.canWrite ?? chat.canWrite;
  const ideas = page && canWrite && unsent.length === 0 && !text && !event
    ? suggestions({ ...chat, last: items.at(-1) }, events) : [];
  return <section className="chat" aria-labelledby="chat-title">
    <div className="chat-head">
      <button type="button" className="text-button chat-back" onClick={onClose} aria-label="Back to all chats"><Icon name="previous" /></button>
      <Avatar token={token} id={chat.id} name={chat.firstName} hasPhoto={chat.hasPhoto} />
      <h2 id="chat-title">{chat.firstName}</h2>
      <div className="chat-links">
        {chat.whatsapp && <a href={'https://wa.me/' + chat.whatsapp.slice(1)} target="_blank" rel="noopener noreferrer"
          aria-label={'Write to ' + chat.firstName + ' on WhatsApp'}>WhatsApp</a>}
        {chat.instagram && <a href={'https://www.instagram.com/' + chat.instagram + '/'} target="_blank" rel="noopener noreferrer"
          aria-label={chat.firstName + ' on Instagram'}>Instagram</a>}
        <button type="button" className="text-button" onClick={() => setReporting(true)}
          aria-label={'Report ' + chat.firstName}>Report</button>
      </div>
    </div>
    {reporting && <><p className="hint">Moderators can’t read your chats. Tell them what {chat.firstName} wrote. Reporting closes
      this chat for both of you.</p>
    <ReportForm person={{ id: chat.id, firstName: chat.firstName }} onSend={onReport} onClose={() => setReporting(false)} /></>}
    <div className="chat-log" role="log" aria-label={'Messages with ' + chat.firstName} tabIndex={0} ref={log}
      onScroll={({ currentTarget: box }) => { atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40; }}>
      {page?.more && <button type="button" className="text-button earlier" onClick={loadEarlier}>Earlier messages</button>}
      {!page && !error && <p role="status">Loading messages…</p>}
      {shown.map((message, index) => {
        const day = message.sentAt && dayLabel(message.sentAt);
        return <React.Fragment key={message.id}>
          {day && day !== (index > 0 && shown[index - 1].sentAt && dayLabel(shown[index - 1].sentAt))
            && <p className="chat-day">{day}</p>}
          <div className={'bubble' + (message.mine ? ' mine' : '')}>
            <span className="visually-hidden">{message.mine ? 'You' : chat.firstName}: </span>
            {message.quote && <blockquote className="quote">{promptText(message.quote)}</blockquote>}
            {/* Plain text: a link stays visible as it is and can't pretend to be something else. */}
            {message.text && <p>{message.text}</p>}
            {message.event && <div className="shared-event">
              <strong>{message.event.title}</strong><span>{startLabel(message.event.startsAt)}</span>
              <button type="button" className="secondary" aria-label={'See ' + message.event.title}
                onClick={() => onOpen(message.event.id)}>{message.mine ? 'See it' : 'See it and join'}</button></div>}
            {message.eventGone && <p className="shared-event">This event is over or no longer available.</p>}
            {message.sentAt && <time dateTime={message.sentAt}>{time.format(new Date(message.sentAt))}</time>}
            {message.state === 'sending' && <span className="sent-state">Sending…</span>}
            {message.state === 'failed' && <span className="sent-state" role="alert">Not sent. {message.reason}{' '}
              {canWrite && <button type="button" className="text-button" onClick={() => send(message)}>Send again</button>}</span>}
          </div>
        </React.Fragment>;
      })}
    </div>
    {error && <p role="alert">{error}</p>}
    {ideas.length > 0 && <div className="ideas" role="group" aria-label="Ideas for a message">{ideas.map(idea =>
      <button key={idea.text} type="button" className="secondary" onClick={() => start(idea)}>{idea.text}</button>)}</div>}
    {!canWrite && <p className="notice">You and {chat.firstName} are no longer friends, so you can read this chat but not
      write.</p>}
    {canWrite && <form className="composer" onSubmit={submit}>
      {event && <p className="attached"><Icon name="calendar" size={16} />{event.title}
        <button type="button" className="text-button" onClick={() => setEvent(null)} aria-label={'Don’t share ' + event.title}>
          <Icon name="close" size={16} /></button></p>}
      {picking && !event && <label>Share an event
        <select defaultValue="" autoFocus onChange={({ target }) => {
          setEvent(events.find(item => item.id === target.value));
          setPicking(false);
          input.current?.focus();
        }}>
          <option value="" disabled>{events.length > 0 ? 'Choose an event' : 'No upcoming events'}</option>
          {events.map(item => <option key={item.id} value={item.id}>{item.title} · {startLabel(item.startsAt)}</option>)}
        </select></label>}
      <div className="composer-row">
        <button type="button" className="secondary icon-button" aria-label="Share an event" aria-expanded={picking}
          onClick={() => setPicking(previous => !previous)}><Icon name="calendar" size={20} /></button>
        <textarea ref={input} rows={1} maxLength={1000} aria-label={'Message to ' + chat.firstName} placeholder="Write a message"
          value={text} onChange={({ target }) => setText(target.value)} onKeyDown={pressed => {
            // Enter sends and Shift+Enter starts a line. While a word is being composed (Japanese), Enter only ends it.
            if (pressed.key === 'Enter' && !pressed.shiftKey && !pressed.nativeEvent.isComposing) submit(pressed);
          }} />
        <button className="icon-button" aria-label="Send" disabled={!text.trim() && !event}><Icon name="send" size={20} /></button>
      </div>
    </form>}
  </section>;
}
