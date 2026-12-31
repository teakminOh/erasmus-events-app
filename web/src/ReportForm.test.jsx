import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ReportForm from './ReportForm.jsx';

const plan = { id: 'e1', kind: 'PLAN', organiserId: 'u7', hostName: 'Lena' };

async function open(onSend) {
  render(<ReportForm event={plan} onSend={onSend} />);
  await userEvent.click(screen.getByRole('button', { name: 'Report this plan' }));
}

describe('ReportForm (F7)', () => {
  it('reports the plan with a reason and optional details', async () => {
    const onSend = vi.fn().mockResolvedValue({ id: 'r1', status: 'OPEN' });
    await open(onSend);
    await userEvent.selectOptions(screen.getByLabelText('What’s wrong?'), 'Offensive or unsafe');
    await userEvent.type(screen.getByLabelText(/Anything else/), '  Meet at a private flat  ');
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));

    expect(onSend).toHaveBeenCalledWith({ eventId: 'e1', reason: 'OFFENSIVE', details: 'Meet at a private flat' });
    expect(await screen.findByRole('status')).toHaveTextContent('A moderator will look at it.');
  });

  it('can report the person who posted it instead', async () => {
    const onSend = vi.fn().mockResolvedValue({});
    await open(onSend);
    await userEvent.click(screen.getByLabelText('Lena, who posted it'));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(onSend).toHaveBeenCalledWith({ userId: 'u7', reason: 'FAKE', details: null });
  });

  it('says so when it was already reported', async () => {
    await open(vi.fn().mockRejectedValue(Object.assign(new Error('You have already reported this'), { status: 409 })));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('status')).toHaveTextContent('You have already reported this.');
  });

  it('shows other errors and keeps the form', async () => {
    await open(vi.fn().mockRejectedValue(Object.assign(new Error('Event not found'), { status: 404 })));
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Event not found');
    expect(screen.getByRole('button', { name: 'Send report' })).toBeInTheDocument();
  });
});
