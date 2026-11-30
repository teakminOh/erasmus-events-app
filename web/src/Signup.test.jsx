import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Signup from './Signup.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

function apiError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

async function fillIn(email = 'ana@isep.ipp.pt') {
  await userEvent.type(screen.getByLabelText('Full name'), ' Ana Silva ');
  await userEvent.type(screen.getByLabelText('University email'), email);
  await userEvent.type(screen.getByLabelText('Password'), 'a-long-password');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('Signup', () => {
  beforeEach(() => { request.mockReset(); });

  it('creates the account and moves on to "check your email"', async () => {
    request.mockResolvedValue({ status: 'CHECK_EMAIL' });
    const onSent = vi.fn();
    render(<Signup onSent={onSent} onSignIn={vi.fn()} />);

    await fillIn();

    expect(request).toHaveBeenCalledWith('/auth/signup', { method: 'POST',
      data: { name: 'Ana Silva', email: 'ana@isep.ipp.pt', password: 'a-long-password' } });
    expect(onSent).toHaveBeenCalledWith('ana@isep.ipp.pt');
  });

  it('shows a wrong university domain at the email field', async () => {
    request.mockRejectedValue(apiError(400, 'UNSUPPORTED_EMAIL_DOMAIN', 'Use your host-university email address.'));
    const onSent = vi.fn();
    render(<Signup onSent={onSent} onSignIn={vi.fn()} />);

    await fillIn('ana@gmail.com');

    const email = screen.getByLabelText('University email');
    expect(await screen.findByRole('alert')).toHaveTextContent('Use your host-university email address.');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Use your host-university email address.');
    expect(onSent).not.toHaveBeenCalled();
  });

  it('shows other errors, such as email being unavailable, below the form', async () => {
    request.mockRejectedValue(apiError(503, 'EMAIL_UNAVAILABLE', 'Verification email is temporarily unavailable.'));
    render(<Signup onSent={vi.fn()} onSignIn={vi.fn()} />);

    await fillIn();

    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(screen.getByLabelText('University email')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });

  it('asks for a password of at least 8 characters', () => {
    render(<Signup onSent={vi.fn()} onSignIn={vi.fn()} />);
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('minlength', '8');
    expect(password).toHaveAccessibleDescription('At least 8 characters.');
  });

  it('shows the privacy notice before the account is created', () => {
    render(<Signup onSent={vi.fn()} onSignIn={vi.fn()} />);
    const notice = screen.getByRole('region', { name: 'Your data' });
    expect(notice).toHaveTextContent('deleted 30 days after your departure date');
    expect(notice).toHaveTextContent('without your name or email');
  });

  it('goes back to sign in', async () => {
    const onSignIn = vi.fn();
    render(<Signup onSent={vi.fn()} onSignIn={onSignIn} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });
});
