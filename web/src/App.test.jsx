import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import App from './App.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));
vi.mock('./Home.jsx', () => ({ default: ({ token, onExpire }) => <button onClick={onExpire}>Home of {token}</button> }));

describe('App sign-up flow', () => {
  beforeEach(() => { request.mockReset(); sessionStorage.clear(); localStorage.clear(); });
  afterEach(() => { history.replaceState(null, '', '/'); });

  it('goes from sign in to create account to check your email', async () => {
    request.mockResolvedValue({ status: 'CHECK_EMAIL' });
    render(<App />);

    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    await userEvent.type(screen.getByLabelText('Full name'), 'Ana');
    await userEvent.type(screen.getByLabelText('University email'), 'ana@isep.ipp.pt');
    await userEvent.type(screen.getByLabelText('Password'), 'a-long-password');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Check your email.' })).toBeInTheDocument();
  });

  it('confirms the emailed link, removes the token from the address and asks to sign in', async () => {
    history.replaceState(null, '', '/#verify-email=tok%2Den');
    request.mockResolvedValue({ status: 'VERIFIED' });
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(request).toHaveBeenCalledWith('/auth/verify-email', { method: 'POST', data: { token: 'tok-en' } });
    expect(location.hash).toBe('');
    expect(screen.getByRole('alert')).toHaveTextContent('Your email is confirmed. Sign in to continue.');
  });
});

describe('App sessions', () => {
  beforeEach(() => { request.mockReset(); sessionStorage.clear(); localStorage.clear(); });
  afterEach(() => { history.replaceState(null, '', '/'); });

  async function signIn(remember) {
    request.mockResolvedValue({ token: 'jwt' });
    await userEvent.type(screen.getByLabelText('University email'), 'ana@isep.ipp.pt');
    await userEvent.type(screen.getByLabelText('Password'), 'a-long-password');
    if (remember) await userEvent.click(screen.getByRole('checkbox', { name: 'Keep me signed in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('Home of jwt');
  }

  it('keeps the login in this tab only, unless the student asks to stay signed in', async () => {
    const { unmount } = render(<App />);
    await signIn(false);
    expect(localStorage).toHaveLength(0);
    unmount();
    sessionStorage.clear();

    render(<App />);
    await signIn(true);
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage.getItem('events-token')).toBe('jwt');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(localStorage).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('clears the address on "Sign out", but keeps it when the login expires', async () => {
    history.replaceState(null, '', '/?q=salsa&tab=messages&chat=p1');
    sessionStorage.setItem('events-token', 'jwt');
    const { unmount } = render(<App />);
    await userEvent.click(screen.getByText('Home of jwt'));
    expect(location.search).toBe('?q=salsa&tab=messages&chat=p1');
    unmount();

    sessionStorage.setItem('events-token', 'jwt');
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(location.search).toBe('');
  });

  it('follows another tab that signs out', () => {
    localStorage.setItem('events-token', 'jwt');
    render(<App />);
    expect(screen.getByText('Home of jwt')).toBeInTheDocument();
    localStorage.clear();
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'events-token', storageArea: localStorage })); });
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('goes on with the login kept on the device when the one of this tab expires', async () => {
    sessionStorage.setItem('events-token', 'old');
    localStorage.setItem('events-token', 'remembered');
    render(<App />);
    await userEvent.click(screen.getByText('Home of old'));
    expect(localStorage.getItem('events-token')).toBe('remembered');
    await userEvent.click(screen.getByText('Home of remembered'));
    expect(screen.getByRole('alert')).toHaveTextContent('Your session expired. Sign in again.');
    expect(localStorage).toHaveLength(0);
  });

  it('asks for a reset link without telling whether there is an account', async () => {
    request.mockResolvedValue({ status: 'CHECK_EMAIL' });
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }));
    await userEvent.type(screen.getByLabelText('University email'), ' ana@isep.ipp.pt ');
    await userEvent.click(screen.getByRole('button', { name: 'Send the link' }));

    expect(await screen.findByRole('status')).toHaveTextContent('If there is an account for ana@isep.ipp.pt');
    expect(request).toHaveBeenCalledWith('/auth/forgot-password', { method: 'POST', data: { email: 'ana@isep.ipp.pt' } });
  });

  it('opens the emailed reset link while signed in, and signs out once the password is changed', async () => {
    localStorage.setItem('events-token', 'jwt');
    history.replaceState(null, '', '/#reset-password=tok%2Den');
    request.mockResolvedValue({ status: 'PASSWORD_CHANGED' });
    render(<App />);
    expect(location.hash).toBe('');
    await userEvent.type(screen.getByLabelText('New password'), 'a-new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Save the new password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your password is changed. Sign in with the new one.');
    expect(request).toHaveBeenCalledWith('/auth/reset-password',
      { method: 'POST', data: { token: 'tok-en', password: 'a-new-password' } });
    expect(localStorage).toHaveLength(0);
  });

  it('offers a new link when the emailed one no longer works', async () => {
    history.replaceState(null, '', '/#reset-password=used');
    request.mockRejectedValue(Object.assign(new Error('This link is invalid or expired. Ask for another.'),
      { status: 400, code: 'INVALID_RESET_TOKEN' }));
    render(<App />);
    await userEvent.type(screen.getByLabelText('New password'), 'a-new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Save the new password' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send a new link' }));
    expect(screen.getByRole('heading', { name: 'Forgot your password?' })).toBeInTheDocument();
  });
});
