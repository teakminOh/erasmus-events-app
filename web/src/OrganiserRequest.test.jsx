import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from './api.js';
import OrganiserRequest from './OrganiserRequest.jsx';

vi.mock('./api.js', async original => ({ ...await original(), request: vi.fn() }));

const photo = new File(['card'], 'card.jpg', { type: 'image/jpeg' });
const pending = { id: 'r1', status: 'PENDING', submittedAt: '2026-12-01T10:00:00Z', organisationName: 'ESN' };

function show() {
  render(<OrganiserRequest token="jwt" onBack={vi.fn()} onExpire={vi.fn()} />);
}

describe('OrganiserRequest (F2)', () => {
  let storage;
  beforeEach(() => {
    request.mockReset();
    storage = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', storage);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('sends the request, uploads the photo with the signed URL and shows it is being reviewed', async () => {
    const mine = [[], [pending]];
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/verification-requests/mine') return mine.shift();
      if (options.method === 'POST') return { id: 'r1', uploadUrl: 'https://storage.example/upload?token=t' };
      throw new Error('Unexpected request ' + path);
    });
    show();

    await userEvent.type(await screen.findByLabelText('Association or programme (optional)'), ' ESN ');
    await userEvent.upload(screen.getByLabelText('Photo of your ID card'), photo);
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(request).toHaveBeenCalledWith('/verification-requests', { method: 'POST', token: 'jwt',
      data: { organisationName: 'ESN' } });
    expect(storage).toHaveBeenCalledWith('https://storage.example/upload?token=t', expect.objectContaining({ method: 'PUT' }));
    expect(storage.mock.calls[0][1].body.get('')).toBe(photo);
    expect(await screen.findByText(/is being reviewed by a moderator/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
  });

  it('refuses a file that is not a JPEG or PNG before sending anything', async () => {
    request.mockResolvedValue([]);
    show();
    const pdf = new File(['%PDF'], 'card.pdf', { type: 'application/pdf' });

    await userEvent.upload(await screen.findByLabelText('Photo of your ID card'), pdf, { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('JPEG or PNG');
    expect(request).toHaveBeenCalledTimes(1);
    expect(storage).not.toHaveBeenCalled();
  });

  it('asks for the photo again when it never arrived', async () => {
    request.mockResolvedValue([{ ...pending, hasPhoto: false }]);
    show();
    expect(await screen.findByText(/hasn’t reached us/)).toBeInTheDocument();
    expect(screen.queryByText(/is being reviewed/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Association or programme (optional)')).toHaveValue('ESN');
    expect(screen.getByRole('button', { name: 'Send request' })).toBeInTheDocument();
  });

  it('shows the upload error when Storage refuses the photo', async () => {
    request.mockImplementation(async (path, options = {}) =>
      options.method === 'POST' ? { id: 'r1', uploadUrl: 'https://storage.example/upload' } : []);
    storage.mockResolvedValue({ ok: false });
    show();

    await userEvent.upload(await screen.findByLabelText('Photo of your ID card'), photo);
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('could not be uploaded');
  });

  it('lets the student send a new photo while no moderator has opened the request', async () => {
    request.mockImplementation(async (path, options = {}) => {
      if (path === '/verification-requests/mine') return [pending];
      if (options.method === 'POST') return { id: 'r1', uploadUrl: 'https://storage.example/upload' };
      throw new Error('Unexpected request ' + path);
    });
    show();

    expect(await screen.findByText(/is being reviewed by a moderator/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send a different photo' }));
    expect(screen.getByLabelText('Association or programme (optional)')).toHaveValue('ESN');
    await userEvent.upload(screen.getByLabelText('Photo of your ID card'), photo);
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(request).toHaveBeenCalledWith('/verification-requests', { method: 'POST', token: 'jwt',
      data: { organisationName: 'ESN' } });
    expect(storage.mock.calls[0][1].body.get('')).toBe(photo);
    expect(await screen.findByRole('button', { name: 'Send a different photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
  });

  it('offers no new photo once a moderator has opened the request', async () => {
    request.mockResolvedValue([{ ...pending, reviewerId: 'm1' }]);
    show();
    expect(await screen.findByText(/is being reviewed by a moderator/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send a different photo' })).not.toBeInTheDocument();
  });

  it('asks for the photo when none was chosen', async () => {
    request.mockResolvedValue([]);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a photo of your ID card.');
    expect(screen.getByLabelText('Photo of your ID card')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the rejection reason and lets the student apply again', async () => {
    request.mockResolvedValue([{ ...pending, status: 'REJECTED', rejectionReason: 'The photo is unreadable.' }]);
    show();
    expect(await screen.findByText('The photo is unreadable.', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send request' })).toBeInTheDocument();
  });

  it('tells an approved student to sign in again', async () => {
    request.mockResolvedValue([{ ...pending, status: 'APPROVED' }]);
    show();
    expect(await screen.findByText(/You’re a verified organiser/)).toBeInTheDocument();
    expect(screen.getByText(/Sign out and sign in again/)).toBeInTheDocument();
  });
});
