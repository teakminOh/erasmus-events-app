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
      data: { email: 'demo.student@uni-demo.pt', password: 'skeleton-demo' } });
    expect(onLogin).toHaveBeenCalledWith('jwt');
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

  it('shows a notice, such as an expired session', () => {
    render(<Login onLogin={vi.fn()} notice="Your session expired. Sign in again." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Your session expired. Sign in again.');
  });
});
