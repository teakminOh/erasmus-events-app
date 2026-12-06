import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EventForm, { toLocalInput, validate } from './EventForm.jsx';

const categories = [{ id: 'c1', name: 'Parties' }, { id: 'c2', name: 'Sports' }];
const valid = { title: 'Welcome Party', startsAt: '2099-12-10T20:00', endsAt: '2099-12-10T23:00', placeName: 'Bar',
  categoryId: 'c1', price: '0', ticketLink: '' };

describe('event validation (rule 5)', () => {
  it('accepts a complete event', () => {
    expect(validate(valid, true)).toEqual({});
  });

  it.each([
    ['a missing title', { title: '' }, 'title'],
    ['a missing place', { placeName: '' }, 'placeName'],
    ['no category', { categoryId: '' }, 'categoryId'],
    ['a negative price', { price: '-1' }, 'price'],
    ['an end before the start', { endsAt: '2099-12-10T19:00' }, 'endsAt'],
    ['a start in the past', { startsAt: '2000-01-01T10:00', endsAt: '2000-01-01T12:00' }, 'startsAt'],
    ['a ticket link that is not https', { ticketLink: 'http://tickets.example' }, 'ticketLink']
  ])('refuses %s', (_, change, field) => {
    expect(validate({ ...valid, ...change }, true)).toHaveProperty(field);
  });

  it('lets an organiser edit an event that already started being planned without moving the start', () => {
    expect(validate({ ...valid, startsAt: '2000-01-01T10:00', endsAt: '2099-01-01T12:00' }, false)).toEqual({});
  });
});

describe('EventForm', () => {
  it('shows each invalid field and does not submit', async () => {
    const onSubmit = vi.fn();
    render(<EventForm categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Price in euros'), { target: { value: '-5' } });
    await userEvent.click(screen.getByRole('button', { name: 'Publish event' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Title')).toHaveAccessibleDescription('Enter a title.');
    expect(screen.getByLabelText('Price in euros')).toHaveAccessibleDescription('0 means free. The price can’t be negative.');
    expect(screen.getByLabelText('Category')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Title')).toHaveFocus();
  });

  it('sends a complete event in the API format', async () => {
    const onSubmit = vi.fn();
    render(<EventForm categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Title'), 'Welcome Party');
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2099-12-10T20:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2099-12-10T23:00' } });
    await userEvent.type(screen.getByLabelText('Place'), 'Student Union Bar');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Parties');
    await userEvent.clear(screen.getByLabelText('Price in euros'));
    await userEvent.type(screen.getByLabelText('Price in euros'), '5.5');
    await userEvent.type(screen.getByLabelText('Ticket link (optional)'), 'https://tickets.example/party');
    await userEvent.click(screen.getByRole('button', { name: 'Publish event' }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Welcome Party', description: '',
      startsAt: new Date('2099-12-10T20:00').toISOString(), endsAt: new Date('2099-12-10T23:00').toISOString(),
      place: { name: 'Student Union Bar', address: '' }, categoryId: 'c1', price: 5.5,
      ticketLink: 'https://tickets.example/party', capacity: 0
    });
  });

  it('sends the number of places, and only when it changed while editing (F21)', async () => {
    const event = { title: 'Algarve', description: '', startsAt: '2099-12-10T08:00:00Z', endsAt: '2099-12-12T20:00:00Z',
      place: { name: 'Lagos', address: '' }, category: { id: 'c2' }, price: 0, ticketLink: null, capacity: 4 };
    const onSubmit = vi.fn();
    render(<EventForm event={event} plan categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Edit plan' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('capacity');

    await userEvent.clear(screen.getByLabelText('Places (optional)'));
    await userEvent.type(screen.getByLabelText('Places (optional)'), '6');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit.mock.calls[1][0].capacity).toBe(6);

    await userEvent.clear(screen.getByLabelText('Places (optional)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit.mock.calls[2][0].capacity).toBe(0); // empty means no limit
  });

  it('accepts only a WhatsApp or Telegram invite as the group chat', async () => {
    const onSubmit = vi.fn();
    render(<EventForm plan categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Group chat link (optional)'), 'https://evil.example/join');
    await userEvent.click(screen.getByRole('button', { name: 'Post plan' }));
    expect(screen.getByLabelText('Group chat link (optional)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('refuses more than 50 places', async () => {
    const onSubmit = vi.fn();
    render(<EventForm plan categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Places (optional)'), { target: { value: '51' } });
    await userEvent.click(screen.getByRole('button', { name: 'Post plan' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Places (optional)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('sends only what changed when editing, so a description edit does not report a new time or place', async () => {
    // Seeded events have seconds; the date inputs keep whole minutes. Resending them would email subscribers.
    const event = { title: 'Party', description: 'Fun', startsAt: '2099-12-10T20:00:30.123Z', endsAt: '2099-12-10T23:00:30.123Z',
      place: { name: 'Bar', address: '' }, category: { id: 'c2' }, price: 3, ticketLink: null };
    const onSubmit = vi.fn();
    render(<EventForm event={event} categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Description (optional)'), ' and games');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    const sent = onSubmit.mock.calls[0][0];
    expect(sent.description).toBe('Fun and games');
    expect(sent).not.toHaveProperty('startsAt');
    expect(sent).not.toHaveProperty('endsAt');
    expect(sent).not.toHaveProperty('place');
  });

  it('sends a changed end time and place when editing', async () => {
    const event = { title: 'Party', description: '', startsAt: '2099-12-10T20:00:30Z', endsAt: '2099-12-10T23:00:30Z',
      place: { name: 'Bar', address: '' }, category: { id: 'c2' }, price: 0, ticketLink: null };
    const onSubmit = vi.fn();
    render(<EventForm event={event} categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2099-12-11T01:00' } });
    await userEvent.clear(screen.getByLabelText('Place'));
    await userEvent.type(screen.getByLabelText('Place'), 'Ribeira');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    const sent = onSubmit.mock.calls[0][0];
    expect(sent).not.toHaveProperty('startsAt');
    expect(sent.endsAt).toBe(new Date('2099-12-11T01:00').toISOString());
    expect(sent.place).toEqual({ name: 'Ribeira', address: '' });
  });

  it('starts from the event when editing and shows API errors', () => {
    const event = { title: 'Party', description: 'Fun', startsAt: '2099-12-10T20:00:00Z', endsAt: '2099-12-10T23:00:00Z',
      place: { name: 'Bar', address: 'Street 1' }, category: { id: 'c2' }, price: 3, ticketLink: null };
    render(<EventForm event={event} categories={categories} busy={false} error="The category must be an approved category"
      onSubmit={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Party');
    expect(screen.getByLabelText('Starts')).toHaveValue(toLocalInput('2099-12-10T20:00:00Z'));
    expect(screen.getByLabelText('Category')).toHaveValue('c2');
    expect(screen.getByRole('alert')).toHaveTextContent('approved category');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('applies a quick plan’s category even when the categories arrive after the form opened (F25)', () => {
    const template = { title: 'Coffee', category: { id: 'c2' }, startsAt: '2099-12-10T18:00:00Z',
      endsAt: '2099-12-10T20:00:00Z', capacity: 4 };
    const props = { template, plan: true, busy: false, error: '', onSubmit: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<EventForm {...props} categories={[]} />);
    rerender(<EventForm {...props} categories={categories} />);
    expect(screen.getByLabelText('Category')).toHaveValue('c2');
    expect(screen.getByLabelText('Places (optional)')).toHaveValue(4);
  });

  it('asks a student only what a plan needs: no price or ticket link, and says "plan" (F20)', async () => {
    const onSubmit = vi.fn();
    render(<EventForm plan categories={categories} busy={false} error="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.queryByLabelText('Price in euros')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ticket link (optional)')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Places (optional)')).toHaveAccessibleDescription(/How many people can join you/);

    await userEvent.click(screen.getByRole('button', { name: 'Post plan' }));
    expect(screen.getByText('Enter when the plan starts.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Title'), 'Coffee');
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2099-12-10T10:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2099-12-10T11:00' } });
    await userEvent.type(screen.getByLabelText('Place'), 'Majestic Café');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'c1');
    await userEvent.click(screen.getByRole('button', { name: 'Post plan' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Coffee', price: 0, ticketLink: null }));
  });
});
