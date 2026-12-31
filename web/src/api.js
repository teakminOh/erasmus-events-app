const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '');

/** Like fetch, but says it in plain words when the server can't be reached. That error has no `status`. */
export async function reach(url, options) {
  try { return await fetch(url, options); }
  catch (err) {
    if (options?.signal?.aborted) throw err; // stopped on purpose
    throw new Error('We can’t reach the server. Check your connection and try again.', { cause: err });
  }
}

async function send(path, { token, method = 'GET', data, signal } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  // A photo is sent as it is, everything else as JSON.
  const file = data instanceof Blob;
  if (data) headers['Content-Type'] = file ? data.type : 'application/json';
  const response = await reach(`${baseUrl}/api/v1${path}`, {
    method, headers, signal, body: file ? data : data ? JSON.stringify(data) : undefined
  });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    const error = new Error(details.message || `Request failed (HTTP ${response.status}).`);
    error.status = response.status;
    error.code = details.code;
    throw error;
  }
  return response;
}

export async function request(path, options) {
  const response = await send(path, options);
  // 204 No Content (for example a moderator's decision) has no body to read.
  return response.status === 204 ? null : response.json();
}

/** A student's profile photo (F26). It needs the token, so an <img> can't load it by itself. */
export async function requestPhoto(userId, token) {
  return (await send('/people/' + userId + '/photo', { token })).blob();
}
