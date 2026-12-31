import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import YourData from './YourData.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const failure = (status, message = 'failed') => async () => { throw Object.assign(new Error(message), { status }); };

function show(props = {}) {
  const handlers = { onExpire: vi.fn(), onDeleted: vi.fn(), ...props };
  render(<YourData token="jwt" {...handlers} />);
  return handlers;
}

describe('Your data (#16)', () => {
  beforeEach(() => { request.mockReset(); });

  it('clears the history only after asking', async () => {
    request.mockResolvedValue(null);
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Clear my history…' }));
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText(/Events still to come stay joined/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Yes, clear my history' }));
    expect(request).toHaveBeenCalledWith('/me/history', { method: 'DELETE', token: 'jwt' });
    expect(await screen.findByRole('status')).toHaveTextContent('Your history is cleared.');
  });

  it('deletes the account after asking, then signs out', async () => {
    request.mockResolvedValue(null);
    const { onDeleted } = show();
    await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }));
    expect(screen.getByText(/This can’t be undone/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(request).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }));
    expect(request).toHaveBeenCalledWith('/me', { method: 'DELETE', token: 'jwt' });
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  });

  it('shows why an account was not deleted, and signs out on 401', async () => {
    request.mockImplementationOnce(failure(403, 'The shared demo accounts can’t be deleted.'));
    const { onDeleted, onExpire } = show();
    await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The shared demo accounts can’t be deleted.');
    expect(onDeleted).not.toHaveBeenCalled();

    request.mockImplementationOnce(failure(401));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }));
    await vi.waitFor(() => expect(onExpire).toHaveBeenCalledOnce());
  });
});
