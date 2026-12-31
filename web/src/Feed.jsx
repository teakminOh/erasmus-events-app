import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { request } from './api.js';
import EventCard from './EventCard.jsx';
import EventDetail from './EventDetail.jsx';
import EventForm from './EventForm.jsx';
import FilterBar from './FilterBar.jsx';
import ForYou from './ForYou.jsx';
import { fromSearch, hasFilters, NO_FILTERS, toApiQuery, toSearch } from './filters.js';
import { withEnded } from './format.js';
import { groupByCategory, groupByDay } from './groups.js';
import Icon from './Icon.jsx';
import MeetPeople from './MeetPeople.jsx';
import Messages from './Messages.jsx';
import MyEvents from './MyEvents.jsx';
import SendToFriend from './SendToFriend.jsx';
import Social from './Social.jsx';
import SurpriseMe from './SurpriseMe.jsx';
import Tabs, { chatFromUrl, pushTab, tabFromUrl } from './Tabs.jsx';
import { fromQuickPlan } from './quickPlans.js';
import { accentStyle } from './theme.js';
import usePageFocus from './usePageFocus.js';
import useScrollTop from './useScrollTop.js';

const KEEP_PLACE = ['discover', 'mine', 'people', 'messages']; // screens that stay where the student left them
const BACK_TO = { discover: 'All events', mine: 'My events', people: 'People', messages: 'Messages' };

// An open event or form is a step in the browser's history, so its back button closes it and shows the screen it was
// opened from. The step is only a note in history.state: the address stays the one of that screen.
const pushStep = step => history.pushState(step, '', location.href);

// The URL keeps the filters, so a reload or a shared link shows the same results. A search that ends after the student
// went to another tab doesn't change the tab.
function keepInUrl(filters) {
  const params = new URLSearchParams(toSearch(filters));
  const now = new URLSearchParams(location.search);
  for (const name of ['tab', 'chat']) if (now.has(name)) params.set(name, now.get(name));
  const search = params.toString();
  history.replaceState(history.state, '', location.pathname + (search ? '?' + search : ''));
}

// Removes ?event=<id> from the address bar and keeps the filters.
function removeEventFromUrl() {
  const params = new URLSearchParams(location.search);
  params.delete('event');
  const search = params.toString();
  history.replaceState(null, '', location.pathname + (search ? '?' + search : ''));
}

export default function Feed({ token, user, onProfile, onExpire, onEditStay, onBecomeOrganiser, onReview }) {
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null); // 'create' or 'edit'
  const [template, setTemplate] = useState(null); // a quick plan that fills in the new form (F25)
  const [hidden, setHidden] = useState(null); // the last hidden event, for "Undo"
  const [hiddenIds, setHiddenIds] = useState([]); // hidden since the page loaded, so "For you" drops them
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(() => fromSearch(location.search));
  const [categories, setCategories] = useState([]);
  // Events changed while the feed was hidden, so "Meet people" drops plans the student has just joined.
  const [changed, setChanged] = useState({});
  const student = user?.role === 'STUDENT';
  const [chosenTab, setTab] = useState(tabFromUrl);
  const tab = student ? chosenTab : 'discover'; // only students have the other screens
  const [chat, setChat] = useState(chatFromUrl); // the id of the friend whose chat is open
  const [waiting, setWaiting] = useState(0); // requests, for the number on "People"
  const [unread, setUnread] = useState(0); // chats with new messages, for the number on "Messages"
  const [friendChanges, setFriendChanges] = useState(0); // lists that name friends load again after each one (F9)
  // A new event is not in the list yet, so the feed reloads when the student goes back to it.
  const stale = useRef(false);
  // An event opened from a link, such as the one in the change email: ?event=<id> (#45).
  const [linkedEvent] = useState(() => new URLSearchParams(location.search).get('event'));
  const active = useRef(null);
  const query = toApiQuery(filters);
  const asked = useRef(query); // an answer to older filters must not replace the events of the newest ones
  const opened = form ? 'form' : detail ? 'event ' + detail.id : null;
  useScrollTop(opened ?? (tab === 'messages' && chat ? 'chat ' + chat : tab), KEEP_PLACE);
  const rememberOpener = usePageFocus(opened);

  async function run(action) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    const api = (path, options) => request(path, { ...options, token, signal: controller.signal });
    try { await action(api); }
    catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  function load(cursor) {
    run(async api => {
      setFailed(!cursor);
      const result = await api('/events' + toApiQuery(filters, cursor));
      if (asked.current !== query) return;
      setItems(previous => cursor ? [...previous, ...result.items] : result.items);
      setNext(result.nextCursor);
      setFailed(false);
    });
  }
  // First page: state is only set once the request settles, and onExpire is read without re-running the effect.
  const showFirstPage = useEffectEvent((controller, result, err) => {
    if (controller.signal.aborted) return;
    setBusy(false);
    if (result) {
      setItems(result.items);
      setNext(result.nextCursor);
      return;
    }
    setFailed(true);
    if (err.status === 401) onExpire();
    else setError(err.message);
  });
  useEffect(() => {
    // Not in `active`: opening an event must not stop a search, nor a search the event.
    const controller = new AbortController();
    asked.current = query;
    request('/events' + query, { token, signal: controller.signal })
      .then(result => showFirstPage(controller, result), err => showFirstPage(controller, null, err));
    return () => controller.abort();
  }, [token, query]);

  // Only approved categories can be filtered on (rule 10). If they fail to load, the other filters still work.
  useEffect(() => {
    let current = true;
    request('/categories', { token })
      .then(list => { if (current) setCategories(list.filter(category => category.approved)); }, () => {});
    return () => { current = false; };
  }, [token]);

  const showLinkedEvent = useEffectEvent((result, err) => {
    if (err?.status === 401) return onExpire();
    // The link has done its job: remove it, so a reload or "All events" shows the feed.
    removeEventFromUrl();
    if (result) {
      setDetail(withEnded(result));
      // Back from its edit form returns to the event. There is no screen of ours before it, hence `linked`.
      history.replaceState({ event: result.id, linked: true }, '', location.href);
    }
    else setError(err.status === 404 ? 'This event is no longer available.' : err.message);
  });
  useEffect(() => {
    if (!linkedEvent) return undefined;
    let current = true;
    request('/events/' + encodeURIComponent(linkedEvent), { token })
      .then(result => { if (current) showLinkedEvent(result); }, err => { if (current) showLinkedEvent(null, err); });
    return () => { current = false; };
  }, [token, linkedEvent]);

  function applyFilters(nextFilters) {
    keepInUrl(nextFilters);
    showFilters(nextFilters);
  }
  function showFilters(nextFilters) {
    // The same request again would not be sent, so it must not wait for it.
    if (toApiQuery(nextFilters) !== query) setBusy(true);
    setFailed(false);
    setError('');
    setFilters(nextFilters);
  }

  function selectTab(next, friend = null) {
    if (next === tab && friend === chat) return closeEvent();
    pushTab(next, friend);
    setTab(next);
    setChat(friend);
    back();
  }
  // The browser's back and forward buttons. The address also has the filters of that moment.
  const travelled = useEffectEvent(() => {
    const step = history.state ?? {};
    setTab(tabFromUrl());
    setChat(chatFromUrl());
    if (step.event && step.event === detail?.id) {
      setError('');
      setForm(step.form ?? null);
    } else {
      back();
      setForm(step.event ? null : step.form ?? null);
      if (step.event) run(async api => {
        const item = await api('/events/' + step.event);
        if (history.state?.event !== step.event) return; // the student went on meanwhile
        update(item);
        setForm(step.form ?? null);
      });
    }
    const past = fromSearch(location.search);
    if (toSearch(past) !== toSearch(filters)) showFilters(past);
  });
  useEffect(() => {
    // After a reload the screen itself is shown, so its step no longer has an open page.
    if (history.state) history.replaceState(null, '', location.href);
    const listener = () => travelled();
    addEventListener('popstate', listener);
    return () => removeEventListener('popstate', listener);
  }, []);

  // Clearing the filters keeps how the feed is grouped.
  const clearFilters = () => applyFilters({ ...NO_FILTERS, view: filters.view });
  // Grouping by category or by day changes only the page, not the request.
  function showBy(view) {
    const nextFilters = { ...filters, view };
    keepInUrl(nextFilters);
    setFilters(nextFilters);
  }
  function seeAllPlans() {
    applyFilters({ ...filters, kind: 'PLAN' });
    document.querySelector('.filters')?.scrollIntoView();
  }
  const byDay = filters.view === 'date';

  function update(item) {
    setDetail(withEnded(item));
    setItems(previous => previous.map(old => old.id === item.id ? item : old));
    setChanged(previous => ({ ...previous, [item.id]: item }));
  }
  /** A new or lost friend changes who is named on the cards. Loaded aside, so it never interrupts the student. */
  function refreshFriends() {
    setFriendChanges(previous => previous + 1);
    const limit = 'limit=' + Math.min(100, Math.max(20, items.length));
    request('/events' + (query ? query + '&' : '?') + limit, { token }).then(result => {
      if (asked.current !== query) return;
      if (filters.friends) { // other events now, not only other names
        setItems(result.items);
        setNext(result.nextCursor);
        return;
      }
      const going = new Map(result.items.map(({ id, friendsGoing, friends }) => [id, { friendsGoing, friends }]));
      setItems(previous => previous.map(item => ({ ...item, ...going.get(item.id) })));
    }, () => {}); // the names are right again at the next load
  }
  /** An event opened on one of the screens. */
  function show(item) {
    update(item);
    pushStep({ event: item.id });
  }
  function openEvent(id) {
    rememberOpener();
    run(async api => show(await api('/events/' + id)));
  }
  function toggle() {
    run(async api => {
      try {
        // Leaving works the same for going and for the waitlist (F21).
        const leaving = detail.subscribed || detail.myStatus === 'WAITLISTED';
        update(await api('/events/' + detail.id + '/subscription', { method: leaving ? 'DELETE' : 'PUT' }));
      } catch (err) {
        if (err.status === 409) update(await api('/events/' + detail.id));
        throw err;
      }
    });
  }

  // ---------- "Not interested" (rule 14, #38) ----------
  function hide(event) {
    run(async api => {
      await api('/events/' + event.id + '/hidden', { method: 'PUT' });
      setItems(previous => previous.filter(item => item.id !== event.id));
      if (detail) closeEvent();
      setHidden({ id: event.id, title: event.title });
      setHiddenIds(previous => [...previous, event.id]);
    });
  }
  function undoHide() {
    run(async api => {
      await api('/events/' + hidden.id + '/hidden', { method: 'DELETE' });
      setHiddenIds(previous => previous.filter(id => id !== hidden.id));
      setHidden(null);
      // Reload the first page, so the event is back in its place in the feed.
      const result = await api('/events' + query);
      if (asked.current !== query) return;
      setItems(result.items);
      setNext(result.nextCursor);
    });
  }

  // ---------- organiser actions (F3, #25) ----------
  function openForm(mode, quickPlan = null) {
    if (!detail) rememberOpener();
    setError('');
    setTemplate(quickPlan && fromQuickPlan(quickPlan));
    setForm(mode);
    pushStep(mode === 'edit' ? { event: detail.id, form: mode } : { form: mode });
  }
  function saveEvent(data) {
    run(async api => {
      const saved = form === 'create'
        ? await api('/events', { method: 'POST', data })
        : await api('/events/' + detail.id, { method: 'PATCH', data });
      update(saved);
      if (form === 'edit') return closeForm();
      stale.current = true;
      setForm(null);
      // The new event takes the place of its form, so going back doesn't show the form again.
      if (history.state?.form) history.replaceState({ event: saved.id }, '', location.href);
      else pushStep({ event: saved.id });
    });
  }
  function cancelEvent() {
    run(async api => update(await api('/events/' + detail.id + '/cancel', { method: 'POST' })));
  }

  function back() {
    setError('');
    setDetail(null);
    if (stale.current) { stale.current = false; load(null); }
  }
  // Closing a page with its own button also takes its step out of the history. An event from a link was the first page
  // here, so going back would leave the site: its step becomes the one of the screen instead.
  function closeEvent() {
    const step = history.state;
    back();
    if (step?.linked) history.replaceState(null, '', location.href);
    else if (step?.event && !step.form) history.back();
  }
  function closeForm() {
    setError('');
    setForm(null);
    if (history.state?.form) history.back();
  }

  // F7: a report goes to the moderators. ReportForm shows the result; an expired session signs out.
  async function report(data) {
    try { return await request('/reports', { method: 'POST', token, data }); }
    catch (err) {
      if (err.status === 401) onExpire();
      throw err;
    }
  }

  const isOwn = event => Boolean(user) && event.organiserId === user.id;
  let page = null;
  if (form) {
    const plan = form === 'edit' ? detail.kind === 'PLAN' : user?.role !== 'ORGANISER';
    page = <EventForm event={form === 'edit' ? detail : null} template={form === 'create' ? template : null} plan={plan}
      categories={categories} busy={busy} error={error}
      onSubmit={saveEvent} onCancel={closeForm} />;
  }
  else if (detail) {
    page = <EventDetail token={token} event={detail} busy={busy} error={error} onToggle={toggle} onHide={() => hide(detail)}
      canManage={isOwn(detail)} onEdit={() => openForm('edit')} onCancelEvent={cancelEvent}
      onReport={report} onBack={closeEvent} backTo={BACK_TO[tab]}
      share={student && <SendToFriend key={detail.id} token={token} event={detail} onExpire={onExpire}
        onChat={id => selectTab('messages', id)} />} />;
  }
  // The feed stays mounted under the form and the event, so going back returns to the same place in it.
  return <>
    {student && !form && <Tabs current={tab} counts={{ people: waiting, messages: unread }}
      onSelect={next => selectTab(next)} />}
    {page}
    <main hidden={page !== null || tab !== 'discover'}><div className="title-row"><h1>Plans and events</h1>
    <div className="actions">
      {/* Students post plans (F20); verified organisers publish official events. */}
      {(user?.role === 'ORGANISER' || user?.role === 'STUDENT') && <button type="button" onClick={() => openForm('create')}>
        <Icon name="plus" />{user.role === 'ORGANISER' ? 'New event' : 'New plan'}</button>}
      {onReview && <button type="button" onClick={onReview}><Icon name="shield" />Organiser requests</button>}
      {onEditStay && <button type="button" className="text-button" onClick={onEditStay}>Edit my stay</button>}
      {onBecomeOrganiser && <button type="button" className="text-button" onClick={onBecomeOrganiser}>Become an organiser</button>}
    </div></div>
    {/* F25: a newcomer first sees plans to join this week and a quick way to ask others to meet. */}
    {student && <MeetPeople token={token} user={user} onExpire={onExpire}
      onOpen={plan => openEvent(plan.id)}
      onJoined={joined => { rememberOpener(); show(joined); }} onQuickPlan={quickPlan => openForm('create', quickPlan)}
      onSeeAll={seeAllPlans} changed={changed} version={friendChanges} />}
    {/* F19: events ranked by the student's interests, each with a reason. No AI. */}
    {student && <ForYou token={token} onExpire={onExpire} changed={changed} hiddenIds={hiddenIds}
      version={friendChanges} onOpen={openEvent} />}
    {/* AI1: picks outside the student's usual categories, computed in the background. */}
    {student && <SurpriseMe token={token} onExpire={onExpire} onOpen={openEvent} />}
    <FilterBar filters={filters} categories={categories} student={student}
      hasStay={Boolean(user?.arrivalDate && user?.departureDate)}
      onApply={applyFilters} onClear={clearFilters} />
    <div className="view-switch" role="group" aria-label="Group the feed">
      <button type="button" className={byDay ? 'secondary' : undefined} aria-pressed={!byDay}
        onClick={() => showBy('')}>By category</button>
      <button type="button" className={byDay ? undefined : 'secondary'} aria-pressed={byDay}
        onClick={() => showBy('date')}>By date</button>
    </div>
    {error && <p role="alert">{error}</p>}{failed && !busy && <button onClick={() => load(null)}>Try again</button>}
    {(byDay ? groupByDay(items) : groupByCategory(items)).map(section => <section key={section.id}
      className="category-section" aria-labelledby={'category-' + section.id} style={byDay ? undefined : accentStyle(section)}>
      <h2 id={'category-' + section.id}>{section.name}</h2>
      <ul className="events">{section.items.map(item => <li key={item.id} style={accentStyle(item.category)}>
        <EventCard token={token} event={item} own={isOwn(item)} disabled={busy} onOpen={() => openEvent(item.id)} />
        {!isOwn(item) && <button type="button" className="text-button hide" disabled={busy} onClick={() => hide(item)}
          aria-describedby={'title-' + item.id}>Not interested</button>}
      </li>)}</ul>
    </section>)}
    {busy && <p role="status">Loading events…</p>}
    {!busy && !failed && items.length === 0 && (hasFilters(filters)
      ? <div className="empty"><p>No events match your filters.</p>
        <button type="button" onClick={clearFilters}>Clear filters</button></div>
      : <p>No upcoming events yet.</p>)}
    {next && <button disabled={busy} onClick={() => load(next)}>Load more events</button>}
  </main>
    {/* F30: what the student goes to, waits for or posted. */}
    {student && <main hidden={page !== null || tab !== 'mine'}>
      <div className="title-row"><h1>My events</h1></div>
      {error && <p role="alert">{error}</p>}
      <MyEvents token={token} userId={user.id} active={page === null && tab === 'mine'} disabled={busy} onExpire={onExpire}
        onOpen={openEvent} onFind={() => selectTab('discover')} />
    </main>}
    {/* F8, F26: who said hi, people who arrived around the same time, and friends. */}
    {student && <main hidden={page !== null || tab !== 'people'}>
      <div className="title-row"><h1>People</h1>
        {onEditStay && <button type="button" className="text-button" onClick={onEditStay}>Edit my stay</button>}</div>
      {error && <p role="alert">{error}</p>}
      <Social token={token} user={user} active={tab === 'people'} onProfile={onProfile} onExpire={onExpire} onReport={report}
        hiddenIds={hiddenIds} onFriends={refreshFriends} onWaiting={setWaiting} onMessage={id => selectTab('messages', id)}
        onOpen={openEvent} />
    </main>}
    {/* F28: chat with friends. */}
    {student && <main hidden={page !== null || tab !== 'messages'} className={chat ? 'chatting' : undefined}>
      <div className="title-row"><h1>Messages</h1></div>
      {error && <p role="alert">{error}</p>}
      <Messages token={token} userId={user.id} active={page === null && tab === 'messages'} openId={chat} version={friendChanges}
        onChat={id => selectTab('messages', id)} onUnread={setUnread} onFindPeople={() => selectTab('people')}
        onExpire={onExpire} onReport={async data => {
          const result = await report(data);
          refreshFriends();
          return result;
        }} onOpen={openEvent} />
    </main>}
    {/* On every screen, because an event can be hidden from the page it was opened from. */}
    <div className="snackbar-area" role="status">
      {hidden && <div className="snackbar">
        <span>“{hidden.title}” is hidden from your feed.</span>
        <button type="button" disabled={busy} onClick={undoHide}>Undo</button>
        <button type="button" className="text-button" onClick={() => setHidden(null)}>Dismiss</button>
      </div>}
    </div>
  </>;
}
