import * as fc from 'fast-check';
import { MemoryRouter, Route, Routes } from 'react-router';
import { meme } from 'utils/fixtures';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import useLikes from '../hooks/useLikes';
import { fetchMeme, fetchMemes, likeMeme, unlikeMeme } from '../MemeAPI';
import Memes from '../Memes';
import Post from '../Post';

vi.mock('../MemeAPI');

const withLikes = (liked: boolean, likes: number) => ({
  ...meme,
  likes: liked ? [{ id: 1 }] : [],
  _count: { ...meme._count, likes },
});

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<Memes />} />
        <Route path="/meme/:memeid" element={<Post />} />
      </Routes>
    </MemoryRouter>
  );

test('A page that was left before it loaded does not take back a like', async () => {
  const visit = fc.record({
    page: fc.constantFrom('feed', 'post'),
    /** Which one responds first. */
    speed: fc.nat(),
  });

  await fc.assert(
    fc.asyncProperty(
      fc.array(visit, { minLength: 1, maxLength: 3 }),
      fc.boolean(),
      fc.integer({ min: 1, max: 900 }),
      async (visits, liked, likes) => {
        useLikes.setState({}, true);
        const before = withLikes(liked, likes);
        const responses = visits.map(({ page, speed }) => {
          let respond = () => {};
          const response = new Promise((resolve) => {
            respond = () => resolve(page === 'feed' ? [before] : before);
          });
          vi.mocked(page === 'feed' ? fetchMemes : fetchMeme).mockReturnValueOnce(response);
          open(page === 'feed' ? '/' : `/meme/${meme.id}`).unmount();
          return { speed, respond };
        });

        vi.mocked(fetchMemes).mockResolvedValueOnce([before]);
        vi.mocked(likeMeme).mockResolvedValue({ LikeMeme: true });
        vi.mocked(unlikeMeme).mockResolvedValue({ UnlikeMeme: true });
        open('/');
        const button = await screen.findByRole('button', { name: /^Like, / });
        await act(async () => void fireEvent.click(button));
        const expectChanged = () => {
          expect(button).toHaveAttribute('aria-pressed', `${!liked}`);
          expect(button).toHaveTextContent(new RegExp(`^${likes + (liked ? -1 : 1)}$`));
        };
        expectChanged();

        for (const { respond } of responses.sort((a, b) => a.speed - b.speed)) {
          await act(async () => respond());
          // The images are measured first
          await act(() => new Promise((resolve) => setTimeout(resolve)));
          expectChanged();
        }
      }
    )
  );
});
