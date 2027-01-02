import * as fc from 'fast-check';
import { MemoryRouter, Route, Routes } from 'react-router';
import useUploadMeme from 'components/meme/hooks/useUploadMeme';
import { act, fireEvent, render, screen, waitFor } from 'utils/test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import Profile, { type UserProfileData } from '../Profile';
import { fetchOlderPosts, fetchUser } from '../UserAPI';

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
    expect(screen.queryByRole('link', { name: 'Edit profile' })).not.toBeInTheDocument();
  });

  test('Link to settings on your own profile', async () => {
    renderProfile();

    expect(await screen.findByRole('link', { name: 'Edit profile' })).toHaveAttribute(
      'href',
      '/profile/settings'
    );
  });

  test("Don't link to settings on someone else's profile", async () => {
    renderProfile({ Context: { user: { id: 2, username: 'someoneElse' } } });

    expect(await screen.findByRole('heading', { name: 'mockUser' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit profile' })).not.toBeInTheDocument();
  });

  test('Show both the display name and the username', async () => {
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, displayname: 'Mock Name' });
    renderProfile();

    expect(await screen.findByRole('heading', { name: 'Mock Name' })).toBeInTheDocument();
    expect(screen.getByText('@mockUser')).toBeInTheDocument();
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
    const columns = await Promise.all([5, 4].map(columnOf));
    expect(new Set(columns).size).toBe(2);
    expect(columns.map((column) => column.textContent)).toEqual([
      'meme 5meme 3meme 1',
      'meme 4meme 2',
    ]);
  });

  test('Scrolling down shows every post once, also after that failed', async () => {
    const all = Array.from({ length: 10 }, (_, i) => 10 - i).map((id) => ({
      id,
      title: `meme ${id}`,
      url: `/${id}.png`,
    }));
    const _count = { memes: 10, likedMemes: 0 };
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes: all.slice(0, 4), _count });
    vi.mocked(fetchOlderPosts).mockImplementation(async (_, before) =>
      all.filter(({ id }) => id < before).slice(0, 4)
    );
    const { IntersectionObserver } = window;
    const observing = new Set<() => void>();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        notify: () => void;
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          this.notify = () => callback([{ isIntersecting: true }]);
        }
        observe() {
          observing.add(this.notify);
        }
        disconnect() {
          observing.delete(this.notify);
        }
      }
    );
    const reachEnd = async () => {
      // It can take a moment after the posts are there
      await waitFor(() => expect(observing.size).toBe(1));
      await act(async () => observing.forEach((notify) => notify()));
    };
    const shown = () =>
      Array.from(document.querySelectorAll('a[href^="/meme/"]'), (link) =>
        Number(link.getAttribute('href')!.split('/')[2])
      ).sort((a, b) => b - a);
    renderProfile();
    await screen.findByRole('link', { name: 'meme 10' });

    await reachEnd();
    expect(fetchOlderPosts).toHaveBeenCalledExactlyOnceWith(1, 7);
    expect(shown()).toEqual([10, 9, 8, 7, 6, 5, 4, 3]);

    vi.mocked(fetchOlderPosts).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await reachEnd();
    // Only the button tries again
    expect(observing.size).toBe(0);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(shown()).toEqual(all.map(({ id }) => id));
    expect(observing.size).toBe(0);
    // Instead of the button
    expect(screen.getByRole('link', { name: 'meme 2' })).toHaveFocus();
    vi.stubGlobal('IntersectionObserver', IntersectionObserver);
  });

  test('All of them load while the end stays close, however fast that is', async () => {
    /** Who wasn't told yet. Browsers only do that after observing, and when it changes. */
    const waiting = new Set<() => void>();
    const { IntersectionObserver } = window;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        notify: () => void;
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          this.notify = () => callback([{ isIntersecting: true }]);
        }
        observe() {
          waiting.add(this.notify);
        }
        disconnect() {
          waiting.delete(this.notify);
        }
      }
    );
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 6 }),
        fc.boolean(),
        async (total, size, isInstant) => {
          waiting.clear();
          const ids = Array.from({ length: total }, (_, i) => total - i);
          const memes = ids.map((id) => ({ id, title: `meme ${id}`, url: `/${id}.png` }));
          const _count = { memes: total, likedMemes: 0 };
          vi.mocked(fetchUser).mockResolvedValue({
            ...profile,
            memes: memes.slice(0, size),
            _count,
          });
          vi.mocked(fetchOlderPosts).mockImplementation(async (_, before) => {
            if (!isInstant) await new Promise((resolve) => setTimeout(resolve));
            return memes.filter(({ id }) => id < before).slice(0, size);
          });
          await act(async () => void renderProfile());
          while (waiting.size) {
            const notified = [...waiting];
            waiting.clear();
            await act(async () => {
              notified.forEach((notify) => notify());
              if (!isInstant) await new Promise((resolve) => setTimeout(resolve, 5));
            });
          }
          expect(screen.getAllByRole('link', { name: /^meme / })).toHaveLength(total);
        }
      )
    );
    vi.stubGlobal('IntersectionObserver', IntersectionObserver);
  });

  test('Your own empty profile leads to uploading', async () => {
    const empty = { memes: [], _count: { memes: 0, likedMemes: 0 } };
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, ...empty });
    renderProfile({ Context: { user: { id: 1, username: 'mockUser' } } });
    fireEvent.click(await screen.findByRole('button', { name: 'Upload a meme' }));
    expect(useUploadMeme.getState().showUploadMeme).toBe(true);
  });

  test('Say so when there are no posts', async () => {
    vi.mocked(fetchUser).mockResolvedValue({
      ...profile,
      memes: [],
      _count: { memes: 0, likedMemes: 0 },
    });
    renderProfile({ Context: { user: undefined } });
    expect(await screen.findByText('mockUser hasn’t posted yet.')).toBeInTheDocument();
  });

  test('Show the likes and comments of each post', async () => {
    const memes = [{ ...profile.memes![0], _count: { likes: 1500, comments: 3 } }];
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes });
    renderProfile();

    const link = await screen.findByRole('link', { name: 'What is a Korean heart?' });
    expect(link).toHaveTextContent(/^1\.5K\s*3/);
    expect(link).toHaveAccessibleDescription('1500 likes, 3 comments');
  });

  test('A video has its controls next to the link of its post, and keys for them', async () => {
    const video = { id: 7, title: 'Dance', url: 'https://ik.imagekit.io/qxhlbjhesx/dance.mp4' };
    const memes = [{ ...video, _count: { likes: 2, comments: 1 } }];
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes });
    renderProfile();

    const link = await screen.findByRole('link', { name: 'Dance' });
    expect(link).toHaveAccessibleDescription('2 likes, 1 comments');
    const player = screen.getByLabelText<HTMLVideoElement>('Dance');
    expect(player.tagName).toBe('VIDEO');
    expect(player.closest('a')).toBeNull();

    const play = vi.spyOn(player, 'play').mockResolvedValue();
    fireEvent.keyDown(player, { key: 'k' });
    expect(play).toHaveBeenCalledOnce();
    expect(player.muted).toBe(true);
    fireEvent.keyDown(player, { key: 'm' });
    expect(player.muted).toBe(false);
    // Those are for the browser
    expect(fireEvent.keyDown(player, { key: 'm', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(player, { key: 'ArrowRight' })).toBe(true);
    expect(player.muted).toBe(false);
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
