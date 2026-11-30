import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import ModeratorQueue from './ModeratorQueue.jsx';

vi.mock('./api.js', () => ({ request: vi.fn() }));

const esn = { id: 'r1', status: 'PENDING', submittedAt: '2026-12-01T10:00:00Z', organisationName: 'Erasmus Student Network' };
const solo = { id: 'r2', status: 'PENDING', submittedAt: '2026-12-01T11:00:00Z', organisationName: null };

function api() {
  request.mockImplementation(async (path, options = {}) => {
    if (path === '/verification-requests') return [esn, solo];
    if (path.endsWith('/id-card-url')) return { url: 'https://storage.example/card-' + path.split('/')[2] };
    if (path.endsWith('/decision') && options.method === 'POST') return undefined;
    throw new Error('Unexpected request ' + path);
  });
}

describe('ModeratorQueue (F2)', () => {
  beforeEach(() => { request.mockReset(); });

  it('lists the waiting requests', async () => {
    api();
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    expect(await screen.findByText('Erasmus Student Network')).toBeInTheDocument();
    expect(screen.getByText('Individual organiser (no association)')).toBeInTheDocument();
  });

  it('shows the ID card, then approves', async () => {
    api();
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Review' }))[0]);

    expect(await screen.findByRole('img', { name: 'ID card sent with this request' }))
      .toHaveAttribute('src', 'https://storage.example/card-r1');
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(request).toHaveBeenCalledWith('/verification-requests/r1/decision', { method: 'POST', token: 'jwt',
      data: { decision: 'APPROVED', reason: null } });
    expect(await screen.findByText(/the student is now an organiser/)).toBeInTheDocument();
    expect(screen.queryByText('Erasmus Student Network')).not.toBeInTheDocument();
  });

  it('requires a reason to reject', async () => {
    api();
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Review' }))[1]);
    await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }));

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give the student a reason.');
    expect(request).not.toHaveBeenCalledWith('/verification-requests/r2/decision', expect.anything());

    await userEvent.type(screen.getByLabelText('Reason for the student'), 'The photo is unreadable.');
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(request).toHaveBeenCalledWith('/verification-requests/r2/decision', { method: 'POST', token: 'jwt',
      data: { decision: 'REJECTED', reason: 'The photo is unreadable.' } });
  });

  it('shows the API message when another moderator is already reviewing', async () => {
    request.mockImplementation(async path => {
      if (path === '/verification-requests') return [esn];
      throw Object.assign(new Error('This request belongs to another reviewer'), { status: 403 });
    });
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('another reviewer');
  });
});
