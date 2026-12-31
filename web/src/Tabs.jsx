import React from 'react';
import Icon from './Icon.jsx';

const TABS = [{ id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'mine', label: 'My events', icon: 'calendar' },
  { id: 'people', label: 'People', icon: 'people', counts: 'waiting for you' },
  { id: 'messages', label: 'Messages', icon: 'chat', counts: 'with new messages' }];

/** The tab in the address: ?tab=people. Discover is the start page, so it has none. */
export function tabFromUrl() {
  const tab = new URLSearchParams(location.search).get('tab');
  return TABS.some(item => item.id === tab) ? tab : 'discover';
}

/** The open chat in the address: ?tab=messages&chat=<the friend's id>. */
export const chatFromUrl = () => tabFromUrl() === 'messages' ? new URLSearchParams(location.search).get('chat') : null;

/** Adds a step to the browser's history, so its back button returns to the previous tab or chat. */
export function pushTab(tab, chat = null) {
  const params = new URLSearchParams(location.search);
  if (tab === 'discover') params.delete('tab');
  else params.set('tab', tab);
  if (chat) params.set('chat', chat);
  else params.delete('chat');
  const search = params.toString();
  history.pushState(null, '', location.pathname + (search ? '?' + search : ''));
}

/** The student's main screens: at the bottom on a phone, in the header on a computer. `counts` is how much is new in each. */
export default function Tabs({ current, counts: numbers = {}, onSelect }) {
  return <nav className="tabs" aria-label="Main">{TABS.map(({ id, label, icon, counts }) => <button key={id} type="button"
    aria-current={id === current ? 'page' : undefined} onClick={() => onSelect(id)}>
    <Icon name={icon} size={20} />{label}{' '}
    {numbers[id] > 0 && <span className="badge">{numbers[id]}<span className="visually-hidden"> {counts}</span></span>}
  </button>)}</nav>;
}
