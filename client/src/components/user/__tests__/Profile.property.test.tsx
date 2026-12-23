import * as fc from 'fast-check';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import Profile from '../Profile';
import { fetchUser } from '../UserAPI';

vi.mock('../UserAPI');

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

const text = fc.stringMatching(/^[a-z0-9]{3,12}$/);
const profiles = fc.uniqueArray(
  fc.record({
    username: text,
    displayname: fc.oneof(fc.constant(null), text),
    links: fc.array(text, { maxLength: 3 }),
  }),
  { minLength: 2, maxLength: 4, selector: ({ username }) => username }
);
const visit = fc.record({
  which: fc.nat(),
  pace: fc.constantFrom('wait', 'slow response', 'fast response'),
});

test('A profile never shows anything from the ones visited before it', async () => {
  await fc.assert(
    fc.asyncProperty(
      profiles,
      fc.array(visit, { minLength: 2, maxLength: 5 }),
      async (profiles, visits) => {
        let delay = 0;
        vi.mocked(fetchUser).mockImplementation(async (name) => {
          const { username, displayname, links } = profiles.find((p) => p.username === name)!;
          await new Promise((resolve) => setTimeout(resolve, delay));
          return {
            id: 1,
            username,
            displayname,
            socialMedias: links.map((title, i) => ({
              uuid: `${username} ${i}`,
              title,
              url: `https://x.com/${title}`,
            })),
            _count: { memes: 0, likedMemes: 0 },
          };
        });
        render(
          <MemoryRouter initialEntries={[`/user/${profiles[0].username}`]}>
            {profiles.map(({ username }) => (
              <Link key={username} to={`/user/${username}`} data-testid={username} />
            ))}
            <Routes>
              <Route path="/user/:username" element={<Profile />} />
            </Routes>
          </MemoryRouter>
        );

        let current = profiles[0];
        for (const { which, pace } of visits) {
          current = profiles[which % profiles.length];
          delay = pace === 'slow response' ? 10 : 0;
          fireEvent.click(screen.getByTestId(current.username));
          if (pace === 'wait') await wait(15);
        }
        await wait(15);

        const { username, displayname, links } = current;
        expect(screen.getByRole('heading').textContent).toBe(
          displayname ? `${displayname} *` : username
        );
        expect(
          Array.from(document.querySelectorAll('a.align-sub'), (link) => link.textContent)
        ).toEqual(links);
      }
    ),
    { numRuns: 60 }
  );
});
