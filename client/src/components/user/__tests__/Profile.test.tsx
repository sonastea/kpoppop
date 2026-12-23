import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { render, screen } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import Profile, { type UserProfileData } from '../Profile';
import { fetchUser } from '../UserAPI';

vi.mock('../UserAPI');

const profile: UserProfileData = {
  id: 1,
  username: 'mockUser',
  role: 'USER',
  memes: [{ id: 80085, title: 'What is a Korean heart?', url: 'https://example.com/heart' }],
  _count: { memes: 12, likedMemes: 34 },
};

const renderProfile = (options?: Parameters<typeof render>[1]) =>
  render(
    <MemoryRouter initialEntries={['/user/mockUser']}>
      <Routes>
        <Route path="/user/:username" element={<Profile />} />
      </Routes>
    </MemoryRouter>,
    options
  );

describe('Render profile page according to authentication status', () => {
  beforeEach(() => {
    vi.mocked(fetchUser).mockResolvedValue(profile);
  });

  test('Render profile page unauthenticated', async () => {
    renderProfile({ Context: { user: undefined } });

    expect(await screen.findByRole('heading', { name: 'mockUser' })).toBeInTheDocument();
    expect(fetchUser).toHaveBeenCalledWith('mockUser');
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('34')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'What is a Korean heart?' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/meme\/80085\//)
    );
    expect(screen.queryByRole('link', { name: 'Profile settings' })).not.toBeInTheDocument();
  });

  test('Link to settings on your own profile', async () => {
    renderProfile();

    expect(await screen.findByRole('link', { name: 'Profile settings' })).toHaveAttribute(
      'href',
      '/profile/settings'
    );
  });

  test("Don't link to settings on someone else's profile", async () => {
    renderProfile({ Context: { user: { id: 2, username: 'someoneElse' } } });

    expect(await screen.findByRole('heading', { name: 'mockUser' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Profile settings' })).not.toBeInTheDocument();
  });

  test('Toggle between display name and username', async () => {
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, displayname: 'Mock Name' });
    renderProfile();

    const heading = await screen.findByRole('heading', { name: /^Mock Name/ });
    await userEvent.click(heading);
    expect(heading).toHaveTextContent(/^mockUser$/);
  });

  test("Show the error when the user doesn't exist", async () => {
    vi.mocked(fetchUser).mockResolvedValue({ errors: { User: 'User not found.' } });
    renderProfile();

    expect(await screen.findByRole('heading', { name: 'User not found.' })).toBeInTheDocument();
  });

  test.each([
    ['is unreachable', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['fails', () => Promise.resolve({ statusCode: 500, message: 'Internal server error' })],
  ])('Show an error when the API %s', async (_name, response) => {
    vi.mocked(fetchUser).mockImplementation(response);
    renderProfile();

    expect(await screen.findByRole('heading', { name: /^Unable to load/ })).toBeInTheDocument();
  });

  test('Posts go from left to right, each in its own column', async () => {
    const memes = [5, 4, 3, 2, 1].map((id) => ({ id, title: `meme ${id}`, url: `/${id}.png` }));
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes });
    renderProfile();

    const columnOf = async (id: number) =>
      (await screen.findByRole('link', { name: `meme ${id}` })).parentElement!;
    const columns = await Promise.all([5, 4, 3].map(columnOf));
    expect(new Set(columns).size).toBe(3);
    expect(columns.map((column) => column.textContent)).toEqual([
      'meme 5meme 2',
      'meme 4meme 1',
      'meme 3',
    ]);
  });
});
