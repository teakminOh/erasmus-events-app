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
