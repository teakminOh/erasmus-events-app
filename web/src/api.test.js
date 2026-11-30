import { afterEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';

describe('request', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('returns the JSON body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":true}', { status: 200 })));
    expect(await request('/me', { token: 'jwt' })).toEqual({ ok: true });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer jwt');
  });

  it('returns null for 204 No Content', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    expect(await request('/verification-requests/r1/decision', { method: 'POST', data: {} })).toBeNull();
  });

  it('throws the API error with its status and code', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":"ACCOUNT_NOT_ACTIVE","message":"Not active"}',
      { status: 403 })));
    await expect(request('/auth/login', { method: 'POST', data: {} }))
      .rejects.toMatchObject({ message: 'Not active', status: 403, code: 'ACCOUNT_NOT_ACTIVE' });
  });
});
