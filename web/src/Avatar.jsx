import React, { useEffect, useState } from 'react';
import { requestPhoto } from './api.js';

// Every photo is loaded once, however often a person is shown. The photos of another account are never kept.
let owner = null;
let photos = new Map();

/** After the student changed or removed their photo: the next Avatar loads it again. */
export function forgetPhoto(id) {
  photos.get(id)?.then(url => URL.revokeObjectURL(url), () => {});
  photos.delete(id);
}

function photoUrl(id, token) {
  if (token !== owner) {
    photos.forEach(photo => photo.then(url => URL.revokeObjectURL(url), () => {}));
    photos = new Map();
    owner = token;
  }
  if (!photos.has(id)) {
    const kept = photos;
    const photo = requestPhoto(id, token).then(blob => URL.createObjectURL(blob));
    kept.set(id, photo);
    photo.catch(() => { if (kept.get(id) === photo) kept.delete(id); }); // tried again the next time the person is shown
  }
  return photos.get(id);
}

/**
 * A round profile photo (F26), or the person's initial when they have none or it can't be loaded. Decorative: the
 * name is always written next to it. A new `version` loads it again, after
 * `forgetPhoto`.
 */
export default function Avatar({ token, id, name, hasPhoto = true, version = 0 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!hasPhoto) return undefined;
    let current = true;
    photoUrl(id, token).then(found => { if (current) setUrl(found); }, () => {});
    return () => {
      current = false;
      setUrl(null);
    };
  }, [token, id, hasPhoto, version]);
  return <span className="avatar" aria-hidden="true">{url ? <img src={url} alt="" /> : (name || '?').charAt(0).toUpperCase()}</span>;
}
