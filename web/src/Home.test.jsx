import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import Home from './Home.jsx';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));

function api(profile) {
  request.mockImplementation(async path => {
    if (path === '/me') return profile;
    if (path === '/categories') return [];
    if (path === '/events') return { items: [], nextCursor: null };
    throw new Error('Unexpected request ' + path);
  });
}

describe('Home', () => {
  beforeEach(() => { request.mockReset(); });

  it('requires a new student to enter their stay before showing the feed (rule 1)', async () => {
    const dates = { arrivalDate: '2027-02-01', departureDate: '2027-07-15' };
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/me' && options.method === 'PATCH') return { role: 'STUDENT', ...options.data };
      if (path === '/me') return { role: 'STUDENT', arrivalDate: null, departureDate: null, interests: [] };
      if (path === '/categories') return [];
      if (path === '/friends') return { friends: [], requests: [], sent: [], invites: [] };
      return { items: [], nextCursor: null };
    });
    render(<Home token="jwt" onExpire={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'When are you here?' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Arrival date'), { target: { value: dates.arrivalDate } });
    fireEvent.change(screen.getByLabelText('Departure date'), { target: { value: dates.departureDate } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Plans and events' })).toBeInTheDocument();
  });

  it('shows the feed to a student with dates, who can still edit the stay', async () => {
    api({ role: 'STUDENT', arrivalDate: '2027-02-01', departureDate: '2027-07-15', interests: [] });
    render(<Home token="jwt" onExpire={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Edit my stay' }));
    expect(screen.getByRole('heading', { name: 'Your stay' })).toBeInTheDocument();
  });

  it('lets a student apply to become an organiser, and a moderator open the requests', async () => {
    api({ role: 'STUDENT', arrivalDate: '2027-02-01', departureDate: '2027-07-15', interests: [] });
    request.mockImplementationOnce(async () => ({ role: 'STUDENT', arrivalDate: '2027-02-01', departureDate: '2027-07-15' }));
    const { unmount } = render(<Home token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('button', { name: 'Become an organiser' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Organiser requests' })).not.toBeInTheDocument();
    unmount();

    api({ role: 'MODERATOR', arrivalDate: null, departureDate: null, interests: [] });
    render(<Home token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('button', { name: 'Organiser requests' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Become an organiser' })).not.toBeInTheDocument();
  });

  it('does not ask organisers for mobility dates', async () => {
    api({ role: 'ORGANISER', arrivalDate: null, departureDate: null, interests: [] });
    render(<Home token="jwt" onExpire={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'Plans and events' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit my stay' })).not.toBeInTheDocument();
  });

  it('can try again when the server could not be reached', async () => {
    api({ role: 'ORGANISER', arrivalDate: null, departureDate: null, interests: [] });
    request.mockRejectedValueOnce(new Error('We can’t reach the server.'));
    render(<Home token="jwt" onExpire={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('We can’t reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Plans and events' })).toBeInTheDocument();
  });

  it('signs out when the token is rejected', async () => {
    request.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));
    const onExpire = vi.fn();
    render(<Home token="expired" onExpire={onExpire} />);
    await vi.waitFor(() => expect(onExpire).toHaveBeenCalledOnce());
  });
});
