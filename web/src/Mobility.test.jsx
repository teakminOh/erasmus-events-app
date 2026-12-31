import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Mobility from './Mobility.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

const parties = { id: 'c1', name: 'Parties', approved: true };
const sports = { id: 'c2', name: 'Sports', approved: true };
const suggested = { id: 'c3', name: 'Board games', approved: false };
const newStudent = { id: 'u1', role: 'STUDENT', arrivalDate: null, departureDate: null, interests: [] };

function api(saved) {
  request.mockImplementation(async (path, options = {}) => {
    if (path === '/categories') return [parties, sports, suggested];
    if (options.method === 'PATCH') return saved ?? { ...newStudent, ...options.data };
    throw new Error('Unexpected request ' + path);
  });
}

function setDates(arrival, departure) {
  fireEvent.change(screen.getByLabelText('Arrival date'), { target: { value: arrival } });
  fireEvent.change(screen.getByLabelText('Departure date'), { target: { value: departure } });
}

describe('Mobility', () => {
  beforeEach(() => { request.mockReset(); });

  it('saves the dates and the chosen approved interests', async () => {
    api();
    const onSaved = vi.fn();
    render(<Mobility token="jwt" profile={newStudent} onSaved={onSaved} onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Sports' }));
    setDates('2027-02-01', '2027-07-15');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(request).toHaveBeenCalledWith('/me', { method: 'PATCH', token: 'jwt',
      data: { arrivalDate: '2027-02-01', departureDate: '2027-07-15', interests: ['c2'],
        homeCountry: '', languages: [], personalisationEnabled: false, discoverable: false,
        instagram: '', whatsapp: '', prompts: [] } });
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('refuses a new departure date in the past, but saves a stay that has just ended', async () => {
    api();
    const { unmount } = render(<Mobility token="jwt" profile={newStudent} onSaved={vi.fn()} onExpire={vi.fn()} />);
    setDates('2020-02-01', '2020-07-15');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('This departure date is in the past.');
    expect(request).not.toHaveBeenCalledWith('/me', expect.anything());
    unmount();

    const ended = { ...newStudent, arrivalDate: '2020-02-01', departureDate: '2020-07-15' };
    const onSaved = vi.fn();
    render(<Mobility token="jwt" profile={ended} onSaved={onSaved} onCancel={vi.fn()} onExpire={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('saves up to two answers for the profile, each for a different sentence (F29)', async () => {
    api();
    const profile = { ...newStudent, arrivalDate: '2027-02-01', departureDate: '2027-07-15',
      prompts: [{ prompt: 'TEACH_ME', answer: 'to surf' }] };
    render(<Mobility token="jwt" profile={profile} onSaved={vi.fn()} onCancel={vi.fn()} onExpire={vi.fn()} />);
    expect(screen.getByLabelText('Your answer 1')).toHaveValue('to surf');
    await userEvent.type(screen.getByLabelText('Your answer 2'), 'tortilla');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose what your answer is about.');
    await userEvent.selectOptions(screen.getByLabelText('Sentence 2'), 'TEACH_ME');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose two different ones.');
    expect(request).not.toHaveBeenCalledWith('/me', expect.anything());
    await userEvent.selectOptions(screen.getByLabelText('Sentence 2'), 'FOOD');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(request).toHaveBeenCalledWith('/me', expect.objectContaining({ data: expect.objectContaining({
      prompts: [{ prompt: 'TEACH_ME', answer: 'to surf' }, { prompt: 'FOOD', answer: 'tortilla' }] }) }));
  });

  it('keeps personalisation off until the student turns it on (rule 15)', async () => {
    api();
    const profile = { ...newStudent, arrivalDate: '2027-02-01', departureDate: '2027-07-15' };
    render(<Mobility token="jwt" profile={profile} onSaved={vi.fn()} onCancel={vi.fn()} onExpire={vi.fn()} />);

    const toggle = screen.getByRole('checkbox', { name: 'Use the events I join to improve “For you”' });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(request).toHaveBeenCalledWith('/me', expect.objectContaining({
      data: expect.objectContaining({ personalisationEnabled: true }) }));
  });

  it('says when the account is deleted, next to the date that decides it (F18)', () => {
    api();
    render(<Mobility token="jwt" profile={newStudent} onSaved={vi.fn()} onExpire={vi.fn()} />);
    expect(screen.getByLabelText('Departure date')).toHaveAccessibleDescription(/deleted 30 days after this date/);
  });

  it('offers only approved categories as interests', async () => {
    api();
    render(<Mobility token="jwt" profile={newStudent} onSaved={vi.fn()} onExpire={vi.fn()} />);
    expect(await screen.findByRole('checkbox', { name: 'Parties' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Board games' })).not.toBeInTheDocument();
  });

  it('shows an error and does not save when departure is not after arrival', async () => {
    api();
    const onSaved = vi.fn();
    render(<Mobility token="jwt" profile={newStudent} onSaved={onSaved} onExpire={vi.fn()} />);

    setDates('2027-07-15', '2027-02-01');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('alert')).toHaveTextContent('departure date must be after your arrival date');
    expect(screen.getByLabelText('Departure date')).toHaveAttribute('aria-invalid', 'true');
    expect(request).not.toHaveBeenCalledWith('/me', expect.anything());
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows the API message for a stay longer than 12 months', async () => {
    request.mockImplementation(async path => {
      if (path === '/categories') return [];
      throw Object.assign(new Error('Enter a stay of up to 12 months.'), { status: 400, code: 'INVALID_MOBILITY_DATES' });
    });
    const onSaved = vi.fn();
    render(<Mobility token="jwt" profile={newStudent} onSaved={onSaved} onExpire={vi.fn()} />);

    setDates('2027-01-01', '2028-06-01');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a stay of up to 12 months.');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('offers to clear the history or delete the account only when editing a saved stay (#16)', async () => {
    api();
    const { unmount } = render(<Mobility token="jwt" profile={newStudent} onSaved={vi.fn()} onExpire={vi.fn()}
      onDeleted={vi.fn()} />);
    expect(screen.queryByRole('heading', { name: 'Your data' })).not.toBeInTheDocument();
    unmount();

    const profile = { ...newStudent, arrivalDate: '2027-02-01', departureDate: '2027-07-15' };
    render(<Mobility token="jwt" profile={profile} onSaved={vi.fn()} onCancel={vi.fn()} onExpire={vi.fn()}
      onDeleted={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete my account…' })).toBeInTheDocument();
  });

  it('starts from the saved stay when editing', async () => {
    api();
    const profile = { ...newStudent, arrivalDate: '2027-02-01', departureDate: '2027-07-15', interests: ['c1'] };
    render(<Mobility token="jwt" profile={profile} onSaved={vi.fn()} onCancel={vi.fn()} onExpire={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Your stay' })).toBeInTheDocument();
    expect(screen.getByLabelText('Arrival date')).toHaveValue('2027-02-01');
    expect(await screen.findByRole('checkbox', { name: 'Parties' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sports' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });
});
