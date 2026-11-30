import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import VerifyEmail from './VerifyEmail.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

describe('VerifyEmail', () => {
  beforeEach(() => { request.mockReset(); });

  it('confirms the token once and continues to sign in', async () => {
    request.mockResolvedValue({ status: 'VERIFIED' });
    const onVerified = vi.fn();
    render(<VerifyEmail token="abc" onVerified={onVerified} onResent={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Confirming your email');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith('/auth/verify-email', { method: 'POST', data: { token: 'abc' } });
    expect(onVerified).toHaveBeenCalledOnce();
  });

  it('explains an expired link and sends a new one', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error('This link is invalid or expired. Request another.'),
      { status: 400, code: 'INVALID_VERIFICATION_TOKEN' }));
    request.mockResolvedValueOnce({ status: 'CHECK_EMAIL' });
    const onResent = vi.fn();
    render(<VerifyEmail token="old" onVerified={vi.fn()} onResent={onResent} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or expired');
    await userEvent.type(screen.getByLabelText('University email'), 'ana@isep.ipp.pt');
    await userEvent.click(screen.getByRole('button', { name: 'Send a new link' }));

    expect(request).toHaveBeenLastCalledWith('/auth/resend-verification', { method: 'POST', data: { email: 'ana@isep.ipp.pt' } });
    expect(onResent).toHaveBeenCalledWith('ana@isep.ipp.pt');
  });
});
