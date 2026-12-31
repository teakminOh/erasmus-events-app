import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, requestPhoto } from './api.js';
import PhotoField from './PhotoField.jsx';
import { toProfilePhoto } from './photo.js';

vi.mock('./api.js', () => ({ request: vi.fn(), requestPhoto: vi.fn(async () => { throw new Error('no photo'); }) }));
vi.mock('./photo.js', () => ({ toProfilePhoto: vi.fn() }));

const original = new File(['with a location'], 'me.png', { type: 'image/png' });
const show = () => render(<PhotoField token="jwt" profile={{ id: 'me', name: 'Ana' }} onExpire={vi.fn()} />);

describe('Profile photo (F26)', () => {
  beforeEach(() => { request.mockReset().mockResolvedValue(null); toProfilePhoto.mockReset(); });

  it('sends the re-encoded picture, never the original, and can remove it', async () => {
    const small = new Blob(['small'], { type: 'image/jpeg' });
    toProfilePhoto.mockResolvedValue(small);
    show();
    await userEvent.upload(screen.getByLabelText('Choose a profile photo'), original);
    expect(await screen.findByText('Photo saved.')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/me/photo', { method: 'PUT', token: 'jwt', data: small });
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Photo removed.')).toBeInTheDocument();
    expect(request).toHaveBeenLastCalledWith('/me/photo', { method: 'DELETE', token: 'jwt' });
  });

  it('shows the new photo after a change, also when the form is opened again', async () => {
    let photo = 'old';
    const small = new Blob(['small'], { type: 'image/jpeg' });
    toProfilePhoto.mockResolvedValue(small);
    request.mockImplementation(async () => { photo = 'new'; return null; });
    requestPhoto.mockImplementation(async () => photo);
    URL.createObjectURL = vi.fn(name => 'blob:' + name);
    URL.revokeObjectURL = vi.fn();
    const shown = () => document.querySelector('.avatar img')?.getAttribute('src');
    const { unmount } = show();
    await vi.waitFor(() => expect(shown()).toBe('blob:old'));
    await userEvent.upload(screen.getByLabelText('Choose a profile photo'), original);
    await vi.waitFor(() => expect(shown()).toBe('blob:new'));
    unmount();
    show();
    await vi.waitFor(() => expect(shown()).toBe('blob:new'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
  });

  it('says so when the picture can’t be opened, and sends nothing', async () => {
    toProfilePhoto.mockRejectedValue(new Error('decode'));
    show();
    await userEvent.upload(screen.getByLabelText('Choose a profile photo'), original);
    expect(await screen.findByRole('alert')).toHaveTextContent('This picture can’t be opened');
    expect(request).not.toHaveBeenCalled();
  });
});
