import React, { useEffect, useEffectEvent, useState } from 'react';
import { request } from './api.js';
import Feed from './Feed.jsx';
import Mobility from './Mobility.jsx';
import ModeratorQueue from './ModeratorQueue.jsx';
import OrganiserRequest from './OrganiserRequest.jsx';
import useScrollTop from './useScrollTop.js';

/** Signed in: a student without stay dates sets them first (#14), everyone else goes to the feed. */
export default function Home({ token, onExpire, onDeleted }) {
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(false);
  const [screen, setScreen] = useState('feed');
  const [error, setError] = useState('');
  const [asked, setAsked] = useState(0);
  useScrollTop(editing ? 'stay' : screen);

  const loaded = useEffectEvent((result, err) => {
    if (result) setProfile(result);
    else if (err.status === 401) onExpire();
    else setError(err.message);
  });
  useEffect(() => {
    let current = true;
    request('/me', { token }).then(result => { if (current) loaded(result); }, err => { if (current) loaded(null, err); });
    return () => { current = false; };
  }, [token, asked]);

  if (error) return <main><p role="alert">{error}</p>
    <button type="button" onClick={() => { setError(''); setAsked(asked + 1); }}>Try again</button></main>;
  if (!profile) return <main><p role="status">Loading…</p></main>;

  const student = profile.role === 'STUDENT';
  // Business rule 1 / F1: after verifying their email, a student must enter their stay before using the app.
  const needsDates = student && (!profile.arrivalDate || !profile.departureDate);
  if (editing || needsDates) {
    return <Mobility token={token} profile={profile} onExpire={onExpire} onDeleted={onDeleted}
      onSaved={saved => { setProfile(saved); setEditing(false); }}
      onCancel={needsDates ? undefined : () => setEditing(false)} />;
  }
  // Organiser verification (F2, #22): students can apply, moderators review.
  if (screen === 'organiser-request') {
    return <OrganiserRequest token={token} onExpire={onExpire} onBack={() => setScreen('feed')} />;
  }
  if (screen === 'moderation') {
    return <ModeratorQueue token={token} onExpire={onExpire} onBack={() => setScreen('feed')} />;
  }
  return <Feed token={token} user={profile} onProfile={setProfile} onExpire={onExpire}
    onEditStay={student ? () => setEditing(true) : undefined}
    onBecomeOrganiser={student ? () => setScreen('organiser-request') : undefined}
    onReview={profile.role === 'MODERATOR' ? () => setScreen('moderation') : undefined} />;
}
