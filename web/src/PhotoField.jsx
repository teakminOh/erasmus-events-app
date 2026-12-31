import React, { useRef, useState } from 'react';
import { request } from './api.js';
import Avatar, { forgetPhoto } from './Avatar.jsx';
import { toProfilePhoto } from './photo.js';

/** Add, change or remove your profile photo (F26). It is saved straight away, apart from the form around it. */
export default function PhotoField({ token, profile, onExpire }) {
  const input = useRef(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function save(action, done) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await action();
      forgetPhoto(profile.id);
      setVersion(previous => previous + 1);
      setStatus(done);
    } catch (err) {
      if (err.status === 401) onExpire();
      else setError(err.message);
    } finally { setBusy(false); }
  }
  function choose(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    save(async () => {
      let photo;
      try { photo = await toProfilePhoto(file); }
      catch { throw new Error('This picture can’t be opened. Try a JPEG or PNG.'); }
      await request('/me/photo', { method: 'PUT', token, data: photo });
    }, 'Photo saved.');
  }

  return <div className="photo-field">
    <Avatar token={token} id={profile.id} name={profile.name} version={version} />
    <div className="field">
      <strong id="photo-label">Profile photo (optional)</strong>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} aria-describedby="photo-label"
          onClick={() => input.current.click()}>{busy ? 'Saving…' : 'Choose a photo'}</button>
        <button type="button" className="text-button" disabled={busy} aria-describedby="photo-label"
          onClick={() => save(() => request('/me/photo', { method: 'DELETE', token }), 'Photo removed.')}>Remove</button>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} aria-label="Choose a profile photo" />
      <span role="status">{status}</span>
      {error && <p role="alert" className="field-error">{error}</p>}
    </div>
  </div>;
}
