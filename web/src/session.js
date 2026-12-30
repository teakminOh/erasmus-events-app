// Where the login is kept (ADR-022): in this tab only, or on this device with "Keep me signed in".
const KEY = 'events-token';
const DRAFT = 'events-draft';

export function readToken() {
  return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
}

export function keepToken(token, remember) {
  dropToken();
  (remember ? localStorage : sessionStorage).setItem(KEY, token);
}

export function dropToken() {
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
}

/** Removes only a login that has ended. The device can still have another one, which this then returns. */
export function dropExpired(token) {
  for (const storage of [sessionStorage, localStorage]) if (storage.getItem(KEY) === token) storage.removeItem(KEY);
  return readToken();
}

/** Calls back when another tab signs in or out on this device. */
export function onOtherTab(callback) {
  const listen = event => { if (event.storageArea === localStorage && (event.key === KEY || event.key === null)) callback(); };
  window.addEventListener('storage', listen);
  return () => window.removeEventListener('storage', listen);
}

/** A message that was being written when the login ended, for the same student and chat. */
export function keepDraft(userId, chatId, text) {
  sessionStorage.setItem(DRAFT, JSON.stringify({ userId, chatId, text }));
}

export function readDraft(userId, chatId) {
  const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
  return draft && draft.userId === userId && draft.chatId === chatId ? draft.text : '';
}

export function dropDraft() {
  sessionStorage.removeItem(DRAFT);
}
