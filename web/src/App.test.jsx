import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import App from './App.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

describe('App sign-up flow', () => {
  beforeEach(() => { request.mockReset(); sessionStorage.clear(); });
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
