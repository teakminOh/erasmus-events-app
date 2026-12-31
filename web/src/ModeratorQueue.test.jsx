import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import ModeratorQueue from './ModeratorQueue.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

const esn = { id: 'r1', applicantName: 'Ana Silva', hasPhoto: true, status: 'PENDING', submittedAt: '2026-12-01T10:00:00Z', organisationName: 'Erasmus Student Network' };
const solo = { id: 'r2', applicantName: 'Ben Jones', hasPhoto: true, status: 'PENDING', submittedAt: '2026-12-01T11:00:00Z', organisationName: null };
let reports = [];
const fakePlan = { id: 'p1', eventId: 'e1', eventTitle: 'Free iPhones at the beach', userId: null, userName: null,
  reason: 'FAKE', details: 'Asks for a deposit', createdAt: '2026-12-20T10:00:00Z', openReports: 2 };
const secondOnPlan = { ...fakePlan, id: 'p2', reason: 'SPAM', details: null };
const spammer = { id: 'u1', eventId: null, eventTitle: null, userId: 'x9', userName: 'Max Spam', reason: 'SPAM',
  details: null, createdAt: '2026-12-21T10:00:00Z', openReports: 1,
  prompts: [{ prompt: 'ASK_ME', answer: 'easy money' }] };

function api() {
  request.mockImplementation(async (path, options = {}) => {
    if (path === '/verification-requests') return [esn, solo];
    if (path === '/reports?status=OPEN') return reports;
    if (path.startsWith('/reports/') && options.method === 'POST') return undefined;
    if (path.endsWith('/id-card-url')) return { url: 'https://storage.example/card-' + path.split('/')[2] };
    if (path.endsWith('/decision') && options.method === 'POST') return undefined;
    throw new Error('Unexpected request ' + path);
  });
}

describe('ModeratorQueue requests (F2)', () => {
  it('names the applicant, and offers no review while the photo is missing', async () => {
    request.mockReset().mockImplementation(async path => path === '/verification-requests'
      ? [esn, { ...solo, hasPhoto: false }] : []);
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    expect(await screen.findByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Review' })).toHaveLength(1);
    expect(screen.getByText('Ben Jones').closest('li')).toHaveTextContent('hasn’t arrived');
  });
});

describe('ModeratorQueue reports (F7)', () => {
  beforeEach(() => { request.mockReset(); reports = [fakePlan, secondOnPlan, spammer]; });

  it('dismisses a report and every other open report on the same plan', async () => {
    api();
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    expect(await screen.findAllByText('Free iPhones at the beach')).toHaveLength(2);
    expect(screen.getByText('“Asks for a deposit”')).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[0]);
    expect(request).toHaveBeenCalledWith('/reports/p1/decision', { method: 'POST', token: 'jwt',
      data: { decision: 'DISMISS' } });
    expect(await screen.findByText(/Dismissed/)).toBeInTheDocument();
    expect(screen.queryByText('Free iPhones at the beach')).not.toBeInTheDocument();
    expect(screen.getByText('Max Spam')).toBeInTheDocument();
  });

  it('asks before suspending a person', async () => {
    api();
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Suspend them…' }));
    expect(request).not.toHaveBeenCalledWith('/reports/u1/decision', expect.anything());
    await userEvent.click(screen.getByRole('button', { name: 'Yes, suspend them' }));
    expect(request).toHaveBeenCalledWith('/reports/u1/decision', { method: 'POST', token: 'jwt',
      data: { decision: 'SUSPEND_USER' } });
    expect(await screen.findByText(/Suspended/)).toBeInTheDocument();
  });

  it('tells the shared demo moderator to use a personal account', async () => {
    request.mockImplementation(async path => {
      if (path === '/verification-requests') return [];
      throw Object.assign(new Error('A moderator account is required'), { status: 403 });
    });
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    expect(await screen.findByText(/personal moderator account/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('ModeratorQueue (F2)', () => {
  beforeEach(() => { request.mockReset(); reports = []; });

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
      if (path === '/reports?status=OPEN') return [];
      throw Object.assign(new Error('This request belongs to another reviewer'), { status: 403 });
    });
    render(<ModeratorQueue token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('another reviewer');
  });
});
