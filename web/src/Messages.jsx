import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import Chat from './Chat.jsx';
import { preview } from './chat.js';
import { dayLabel, time } from './format.js';
import usePolling from './usePolling.js';

const EVERY = 30_000;

/**
 * The "Messages" screen (F28): every friend, whoever waits for an answer first, and the open chat (`openId`). It keeps
 * asking for new messages on the other screens too, for the number on the tab (`onUnread`: chats with new messages).
 */
export default function Messages({ token, userId, active, openId, version, onChat, onOpen, onExpire, onReport, onUnread, onFindPeople }) {
  const [chats, setChats] = useState(null);
  const [error, setError] = useState('');
  const [asked, setAsked] = useState(0);
  const [reported, setReported] = useState(null); // a report closes the chat, so the thanks is shown in its place

  usePolling(async isCurrent => {
    try {
      const result = await request('/chats', { token });
      if (!isCurrent()) return;
      setChats(result.items);
      setError('');
    } catch (err) {
      if (!isCurrent()) return;
      if (err.status === 401) onExpire();
      // Only the hosted API (PostgreSQL) has the endpoint; without it there are no messages.
      else if (err.status === 404) setChats([]);
      else setError('Your messages aren’t available right now. Trying again…');
    }
  }, { ms: EVERY, version: `${asked} ${version} ${openId}` });

  const unread = chats?.filter(chat => chat.unread > 0).length ?? 0;
  const tellUnread = useEffectEvent(count => onUnread(count));
  useEffect(() => { tellUnread(unread); }, [unread]);

  const open = chats?.find(chat => chat.id === openId);
  return <div className={'messages' + (openId ? ' with-chat' : '')}>
    <section className="chat-list" aria-label="Chats">
      {error && <p role="alert">{error}</p>}
      {!chats && !error && <p role="status">Loading your messages…</p>}
      {chats?.length === 0 && <div className="empty"><p>No messages yet.</p>
        <span>You can write to people once you’re friends. Say hi to someone who arrived when you did.</span>
        <button type="button" onClick={onFindPeople}>Find people</button></div>}
      {chats?.length > 0 && <ul>{chats.map(chat => <li key={chat.id}>
        <button type="button" className={chat.unread > 0 ? 'unread' : undefined} aria-current={chat.id === openId || undefined}
          onClick={() => onChat(chat.id)}>
          <Avatar token={token} id={chat.id} name={chat.firstName} hasPhoto={chat.hasPhoto} />
          <span className="chat-line"><strong>{chat.firstName}</strong>
            <span className="chat-preview">{preview(chat)}</span></span>
          <span className="chat-side">
            {chat.last && <span>{dayLabel(chat.last.sentAt) === 'Today' ? time.format(new Date(chat.last.sentAt))
              : dayLabel(chat.last.sentAt, true)}</span>}
            {chat.unread > 0 ? <span className="badge">{chat.unread}<span className="visually-hidden"> new</span></span>
              : chat.yourTurn && <span className="pill friends">Your turn</span>}
          </span>
        </button></li>)}</ul>}
    </section>
    {open ? <Chat key={open.id} token={token} userId={userId} chat={open} active={active} onExpire={onExpire} onReport={async data => {
      const result = await onReport(data);
      setReported(open.id);
      setAsked(previous => previous + 1);
      return result;
    }} onOpen={onOpen} onClose={() => onChat(null)} onChanged={() => setAsked(previous => previous + 1)} />
      : openId && chats ? <section className="chat"><p role="status">{reported === openId
        ? 'Thanks for telling us. A moderator will look at it. This chat is closed.' : 'This chat is no longer available.'}</p>
        <button type="button" className="text-button" onClick={() => onChat(null)}>All chats</button></section>
        : chats?.length > 0 && <section className="chat none"><p>Choose a chat to read it.</p></section>}
  </div>;
}
