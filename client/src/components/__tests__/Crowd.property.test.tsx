import { fetchMemes } from 'components/meme/MemeAPI';
import MemePage from 'components/meme/MemePage';
import NoConversation from 'components/messages/NoConversation';
import { FormPage } from 'components/user/FormParts';
import Profile from 'components/user/Profile';
import { fetchUser } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { meme } from 'utils/fixtures';
import { act, fireEvent, render, user } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ContactUs from '../ContactUs';
import Notice from '../Notice';

vi.mock('components/meme/MemeAPI');
vi.mock('components/user/UserAPI');

/** Without a variant like `hover:` or an opacity, because those let the lights through. */
const OPAQUE = /(^|\s)bg-(page|card|raised|primary)(?=\s|$)/;

/**
 * The text that would be directly on top of the crowd if both are in the same place. There is no
 * layout in jsdom, so this doesn't depend on the size of the screen or how far it's scrolled.
 */
const textOnCrowd = () => {
  const crowd = document.querySelector('.crowd');
  if (!crowd) throw new Error('There is no crowd on this page');

  const isCovered = (element: Element | null) => {
    // Whatever is around the crowd as well is behind it
    for (let e = element; e && !e.contains(crowd); e = e.parentElement)
      if (OPAQUE.test(e.getAttribute('class') ?? '')) return true;
    return false;
  };

  const found: string[] = [];
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const { parentElement, textContent } = texts.currentNode;
    if (!textContent?.trim() || crowd.contains(parentElement)) continue;
    if (parentElement?.closest('.sr-only')) continue;
    if (!isCovered(parentElement)) found.push(textContent);
  }
  return found;
};

const text = fc.stringMatching(/^[a-z가-힣]{1,20}( [a-z가-힣]{1,20}){0,5}$/);
const username = fc.stringMatching(/^[a-z0-9]{3,12}$/);

type Page = { ui: ReactNode; path?: string; setUp?: () => void };

/** Everything that has a crowd, with whatever it can show in front of it. */
const pages: Record<string, fc.Arbitrary<Page>> = {
  '/src/components/Notice.tsx': fc
    .record({
      title: text,
      text: fc.option(text, { nil: undefined }),
      quiet: fc.boolean(),
      children: fc.option(text, { nil: undefined }),
    })
    .map((props) => ({ ui: <Notice {...props} /> })),

  '/src/components/ContactUs.tsx': fc.constant({ ui: <ContactUs /> }),

  '/src/components/messages/NoConversation.tsx': fc
    .array(
      fc.record({
        username,
        displayname: fc.option(text, { nil: undefined }),
        unread: fc.nat({ max: 200 }),
      }),
      { maxLength: 3 }
    )
    .map((users) => {
      const conversations = users.map((user, id) => ({
        ...user,
        id,
        convid: `c${id}`,
        messages: [],
        status: 'ACTIVE',
      }));
      return { ui: <NoConversation conversations={conversations} setRecipient={() => {}} /> };
    }),

  '/src/components/user/FormParts.tsx': fc
    .record({ title: text, text: fc.option(text, { nil: undefined }), children: text })
    .map((props) => ({ ui: <FormPage {...props} /> })),

  '/src/components/user/Profile.tsx': fc
    .record({
      username: fc.oneof(username, fc.constant(user.username!)),
      displayname: fc.option(text),
      links: fc.array(username, { maxLength: 3 }),
      outcome: fc.constantFrom('empty', 'empty', 'not found', 'offline'),
    })
    .map(({ username, displayname, links, outcome }) => ({
      ui: <Profile />,
      path: `/user/${username}`,
      setUp: () =>
        vi.mocked(fetchUser).mockImplementation(async () => {
          if (outcome === 'offline') throw new TypeError('Failed to fetch');
          if (outcome === 'not found') return { errors: { User: 'User not found' } };
          return {
            id: 1,
            username,
            displayname,
            socialMedias: links.map((title, i) => ({
              uuid: `${i}`,
              title,
              url: `https://x.com/${title}`,
            })),
            _count: { memes: 0, likedMemes: 3 },
          };
        }),
    })),

  '/src/components/meme/MemePage.tsx': fc
    .record({
      titles: fc.array(text, { maxLength: 3 }),
      // How many requests work before they start to fail
      working: fc.integer({ min: 0, max: 3 }),
    })
    .map(({ titles, working }) => ({
      ui: <MemePage />,
      setUp: () => {
        let requests = 0;
        vi.mocked(fetchMemes).mockImplementation(async (cursor) => {
          if (requests++ >= working) throw new TypeError('Failed to fetch');
          return cursor ? [] : titles.map((title, i) => ({ ...meme, id: 100 - i, title }));
        });
      },
    })),
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

let visits = 0;

const settle = async () => {
  await act(() => new Promise((resolve) => setImmediate(resolve)));
  await act(() => vi.advanceTimersByTimeAsync(2000));
};

test.each(Object.entries(pages))(
  'No text is directly on top of the crowd in %s',
  async (_, page) => {
    await fc.assert(
      fc.asyncProperty(page, async ({ ui, path = '/', setUp }) => {
        // The feed would continue where the last visit with the same key left it
        const visit = { pathname: path, key: `visit ${++visits}` };
        setUp?.();
        render(
          <MemoryRouter initialEntries={[visit]}>
            <Routes>
              <Route path="/" element={ui} />
              <Route path="/user/:username" element={ui} />
            </Routes>
          </MemoryRouter>
        );
        await settle();
        expect(textOnCrowd()).toEqual([]);

        // The end of the feed
        fireEvent.scroll(window);
        await settle();
        expect(textOnCrowd()).toEqual([]);
      })
    );
  }
);

test('Everything with a crowd is tested above', () => {
  const sources = import.meta.glob<string>('/src/**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const withCrowd = Object.keys(sources).filter(
    (path) => !path.includes('__tests__') && /<Crowd\b/.test(sources[path])
  );
  expect(withCrowd.sort()).toEqual(Object.keys(pages).sort());
});
