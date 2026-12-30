import React, { useState } from 'react';
import { request } from './api.js';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';

/** "Send to a friend" on an event's page: one tap on a friend puts the event in their chat (F28). */
export default function SendToFriend({ token, event, onExpire, onChat }) {
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState(null);
  const [sent, setSent] = useState({}); // friend id: { id: the message's id, state: 'sending' | 'sent' | 'failed' }
  const [error, setError] = useState('');

  function failed(err) {
    if (err.status === 401) onExpire();
    else setError(err.status ? err.message : 'Check your connection and try again.');
  }
  async function toggle() {
    setOpen(!open);
    if (open || friends) return;
    setError('');
    try { setFriends((await request('/chats', { token })).items.filter(chat => chat.canWrite)); }
    catch (err) { setOpen(false); failed(err); }
  }
  async function send(friend) {
    // The same id when it is tried again, so it never arrives twice.
    const id = sent[friend.id]?.id ?? crypto.randomUUID();
    const settle = state => setSent(previous => ({ ...previous, [friend.id]: { id, state } }));
    setError('');
    settle('sending');
    try {
      await request('/chats/' + friend.id + '/messages', { method: 'POST', token, data: { id, text: null, eventId: event.id } });
      settle('sent');
    } catch (err) {
      settle('failed');
      failed(err);
    }
  }

  return <div className="send-to">
    <button type="button" className="secondary" aria-expanded={open} onClick={toggle}><Icon name="send" />Send to a friend</button>
    {open && !friends && <p role="status">Loading your friends…</p>}
    {open && friends?.length === 0 && <p>You can send it to people once you’re friends. Say hi to someone in “People”.</p>}
    {open && friends?.length > 0 && <ul>{friends.map(friend => {
      const state = sent[friend.id]?.state;
      return <li key={friend.id}>
        <Avatar token={token} id={friend.id} name={friend.firstName} hasPhoto={friend.hasPhoto} />
        <strong>{friend.firstName}</strong>
        <span role="status">{state === 'sent' && 'Sent'}</span>
        {state === 'sent'
          ? <button type="button" className="text-button" onClick={() => onChat(friend.id)}
            aria-label={'Open your chat with ' + friend.firstName}>Open chat</button>
          : <button type="button" className="secondary" disabled={state === 'sending'} onClick={() => send(friend)}
            aria-label={'Send to ' + friend.firstName}>{state === 'failed' ? 'Try again' : 'Send'}</button>}
      </li>;
    })}</ul>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
