import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Login from './Login.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

async function signIn(email = 'demo.student@uni-demo.pt', password = 'skeleton-demo') {
  await userEvent.type(screen.getByLabelText('University email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('Login', () => {
  beforeEach(() => { request.mockReset(); });

  it('sends the trimmed email and passes the token on', async () => {
    request.mockResolvedValue({ token: 'jwt' });
    const onLogin = vi.fn();
    render(<Login onLogin={onLogin} notice="" />);

    await signIn('  demo.student@uni-demo.pt ');

    expect(request).toHaveBeenCalledWith('/auth/login', { method: 'POST',
      data: { email: 'demo.student@uni-demo.pt', password: 'skeleton-demo', remember: false } });
    expect(onLogin).toHaveBeenCalledWith('jwt', false);
  });

  it('keeps the student signed in when they ask for it', async () => {
    request.mockResolvedValue({ token: 'jwt' });
    const onLogin = vi.fn();
    render(<Login onLogin={onLogin} notice="" />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Keep me signed in' }));
    await signIn();

    expect(request.mock.lastCall[1].data.remember).toBe(true);
    expect(onLogin).toHaveBeenCalledWith('jwt', true);
  });

  it('shows the API message when sign-in fails', async () => {
    request.mockRejectedValue(new Error('Wrong email or password'));
    const onLogin = vi.fn();
    render(<Login onLogin={onLogin} notice="" />);

    await signIn();

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
    expect(onLogin).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('explains that an unverified account must confirm its email and can get a new link', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error('This account is not active'),
      { status: 403, code: 'ACCOUNT_NOT_ACTIVE' }));
    request.mockResolvedValueOnce({ status: 'CHECK_EMAIL' });
    const onResent = vi.fn();
    render(<Login onLogin={vi.fn()} onResent={onResent} onSignup={vi.fn()} notice="" />);

    await signIn('ana@isep.ipp.pt');

    expect(await screen.findByRole('alert')).toHaveTextContent('Confirm your email first');
    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));
    expect(request).toHaveBeenLastCalledWith('/auth/resend-verification', { method: 'POST', data: { email: 'ana@isep.ipp.pt' } });
    expect(onResent).toHaveBeenCalledWith('ana@isep.ipp.pt');
  });

  it('tells a suspended student so, without offering a new link', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error('A moderator suspended this account, so you can’t sign in.'),
      { status: 403, code: 'ACCOUNT_SUSPENDED' }));
    render(<Login onLogin={vi.fn()} notice="" />);
    await signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent('A moderator suspended this account');
    expect(screen.queryByRole('button', { name: 'Send a new link' })).not.toBeInTheDocument();
  });

  it('links to account creation', async () => {
    const onSignup = vi.fn();
    render(<Login onLogin={vi.fn()} onSignup={onSignup} notice="" />);
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(onSignup).toHaveBeenCalledOnce();
  });

  it('shows a notice, such as an expired session', () => {
    render(<Login onLogin={vi.fn()} notice="Your session expired. Sign in again." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Your session expired. Sign in again.');
  });
});
