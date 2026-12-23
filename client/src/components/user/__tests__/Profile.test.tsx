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

  test('Show the likes and comments of each post', async () => {
    const memes = [{ ...profile.memes![0], _count: { likes: 1500, comments: 3 } }];
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes });
    renderProfile();

    const link = await screen.findByRole('link', { name: 'What is a Korean heart?' });
    expect(link).toHaveTextContent(/^1\.5K\s*3/);
    expect(link).toHaveAccessibleDescription('1500 likes, 3 comments');
  });

  test('Only the thumbnail of the post that is opened takes part in the transition', async () => {
    const memes = [1, 2].map((id) => ({ id, title: `meme ${id}`, url: `/${id}.png` }));
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes });
    renderProfile();

    await screen.findByRole('link', { name: 'meme 1' });
    const image = (id: number) =>
      screen.getByRole('link', { name: `meme ${id}` }).querySelector('img')!;
    const open = (id: number) =>
      window.dispatchEvent(
        Object.assign(new Event('pageswap'), {
          viewTransition: {},
          activation: { entry: { url: `https://kpoppop.com/meme/${id}/meme_${id}` } },
        })
      );
    const named = () =>
      [1, 2].filter((id) => image(id).style.getPropertyValue('view-transition-name'));
    for (const id of [1, 2])
      image(id).getBoundingClientRect = () => ({ top: 10, bottom: 100 }) as DOMRect;

    open(1);
    expect(named()).toEqual([1]);
    // Coming back leaves the page as it was, and then another one is opened
    open(2);
    expect(named()).toEqual([2]);
    open(3);
    expect(named()).toEqual([]);
  });
});
