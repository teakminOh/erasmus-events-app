import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import CheckEmail from './CheckEmail.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

describe('CheckEmail', () => {
  beforeEach(() => { request.mockReset(); });

  it('tells the student where the link was sent', () => {
    render(<CheckEmail email="ana@isep.ipp.pt" onSignIn={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Check your email.' })).toBeInTheDocument();
    expect(screen.getByText('ana@isep.ipp.pt')).toBeInTheDocument();
  });

  it('resends the link for the same address', async () => {
    request.mockResolvedValue({ status: 'CHECK_EMAIL' });
    render(<CheckEmail email="ana@isep.ipp.pt" onSignIn={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Resend link' }));

    expect(request).toHaveBeenCalledWith('/auth/resend-verification', { method: 'POST', data: { email: 'ana@isep.ipp.pt' } });
    // The API doesn't say whether the one-minute limit stopped it.
    expect(await screen.findByText(/more than a minute old, a new link is on its way/)).toBeInTheDocument();
  });

  it('shows an error when the link cannot be sent', async () => {
    request.mockRejectedValue(new Error('Verification email is temporarily unavailable.'));
    render(<CheckEmail email="ana@isep.ipp.pt" onSignIn={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Resend link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
  });
});
