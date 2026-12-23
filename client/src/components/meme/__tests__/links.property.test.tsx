import Profile from 'components/user/Profile';
import { fetchUser } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import { matchPath, MemoryRouter } from 'react-router';
import { meme } from 'utils/fixtures';
import { render, waitFor } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import { fetchMemes } from '../MemeAPI';
import MemeLazyImage from '../MemeLazyImage';
import Memes from '../Memes';

vi.mock('../MemeAPI');
vi.mock('components/user/UserAPI');
vi.mock('../UploadMeme', () => ({ default: () => null }));

const id = fc.integer({ min: 1 });
const title = fc.oneof(
  fc.string({ minLength: 3, maxLength: 30 }),
  fc.string({ unit: fc.constantFrom('/', '?', '#', '%', '.', '\\', '&', ' ', 'a'), minLength: 3 })
);

const profile = { id: 1, username: 'mockUser', role: 'USER', _count: { memes: 1, likedMemes: 0 } };
const pages = {
  Memes: (post: typeof meme) => {
    vi.mocked(fetchMemes).mockResolvedValue([post]);
    return <Memes />;
  },
  Profile: (post: typeof meme) => {
    vi.mocked(fetchUser).mockResolvedValue({ ...profile, memes: [post] });
    return <Profile />;
  },
};

test.each(Object.entries(pages))(
  '%s links to a post whatever its title is',
  async (_name, page) => {
    await fc.assert(
      fc.asyncProperty(id, title, async (id, title) => {
        const { container } = render(page({ ...meme, id, title }), { wrapper: MemoryRouter });
        await waitFor(() => expect(container.querySelector('a[href^="/meme/"]')).not.toBeNull());

        for (const link of container.querySelectorAll('a[href^="/meme/"]')) {
          const { pathname, search, hash } = new URL(link.getAttribute('href')!, location.origin);
          const match = matchPath('/meme/:memeid/:title', pathname);
          expect(match?.params.memeid).toBe(`${id}`);
          expect(decodeURIComponent(match!.params.title!)).toBe(title.replace(/ /g, '_'));
          expect(search + hash).toBe('');
        }
      })
    );
  }
);

test('Only links to mp4 files are shown as a video', async () => {
  const extension = fc.constantFrom('mp4', 'MP4', 'png', 'jpg', 'gif', 'mp4.png');
  const query = fc.constantFrom('', '?tr=w-640', '?file=a.mp4', '#t=1.5');

  await fc.assert(
    fc.property(fc.webUrl(), extension, query, (url, extension, query) => {
      const src = `${url.replace(/\/$/, '')}/file.${extension}${query}`;
      const { container } = render(
        <MemeLazyImage id={1} src={src} title="Dance" alt="Dance" visibleByDefault />
      );

      const isVideo = extension.toLowerCase() === 'mp4';
      expect(container.querySelectorAll('video')).toHaveLength(isVideo ? 1 : 0);
      expect(container.querySelectorAll('picture')).toHaveLength(isVideo ? 0 : 1);
    })
  );
});
