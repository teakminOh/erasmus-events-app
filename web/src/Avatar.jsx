import React, { useEffect, useState } from 'react';
import { requestPhoto } from './api.js';

/**
 * A round profile photo (F26), or the person's initial when they have none or it can't be loaded. Decorative: the
 * name is always written next to it.
 */
export default function Avatar({ token, id, name, hasPhoto = true, version = 0 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!hasPhoto) return undefined;
    let current = true;
    let created;
    requestPhoto(id, token).then(blob => {
      if (!current) return;
      created = URL.createObjectURL(blob);
      setUrl(created);
    }, () => {});
    return () => {
      current = false;
      setUrl(null);
      if (created) URL.revokeObjectURL(created);
    };
  }, [token, id, hasPhoto, version]);
  return <span className="avatar" aria-hidden="true">{url ? <img src={url} alt="" /> : (name || '?').charAt(0).toUpperCase()}</span>;
}
