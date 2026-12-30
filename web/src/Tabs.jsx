import React from 'react';
import Icon from './Icon.jsx';

const TABS = [{ id: 'discover', label: 'Discover', icon: 'search' }, { id: 'people', label: 'People', icon: 'people' }];

/** The tab in the address: ?tab=people. Discover is the start page, so it has none. */
export function tabFromUrl() {
  const tab = new URLSearchParams(location.search).get('tab');
  return TABS.some(item => item.id === tab) ? tab : 'discover';
}

/** Adds a step to the browser's history, so its back button returns to the previous tab. */
export function pushTab(tab) {
  const params = new URLSearchParams(location.search);
  if (tab === 'discover') params.delete('tab');
  else params.set('tab', tab);
  const search = params.toString();
  history.pushState(null, '', location.pathname + (search ? '?' + search : ''));
}

/** The student's main screens: at the bottom on a phone, in the header on a computer. `counts` is what waits in each. */
export default function Tabs({ current, counts = {}, onSelect }) {
  return <nav className="tabs" aria-label="Main">{TABS.map(({ id, label, icon }) => <button key={id} type="button"
    aria-current={id === current ? 'page' : undefined} onClick={() => onSelect(id)}>
    <Icon name={icon} size={20} />{label}{' '}
    {counts[id] > 0 && <span className="badge">{counts[id]}<span className="visually-hidden"> waiting for you</span></span>}
  </button>)}</nav>;
}
