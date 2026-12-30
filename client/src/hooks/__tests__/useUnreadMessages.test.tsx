import { fetchUnreadCount } from 'components/messages/MessagesAPI';
import NavBar from 'components/NavBar';
import * as fc from 'fast-check';
import { MemoryRouter } from 'react-router';
import { act, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setUnreadCount } from '../useUnreadMessages';

vi.mock('components/messages/MessagesAPI');

const renderNav = (path = '/', Context = {}) =>
  render(<NavBar />, {
    Context,
    wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>,
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const setHidden = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  document.dispatchEvent(new Event('visibilitychange'));
};
/** One in the bar and one at the bottom of phones. */
const messagesLinks = (name: string) => screen.queryAllByRole('link', { name });

beforeEach(() => {
  vi.useFakeTimers();
  setUnreadCount(0);
  // As if that was long ago
  vi.setSystemTime(Date.now() + 1e6);
  vi.mocked(fetchUnreadCount).mockReset().mockResolvedValue({ count: 3 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('Shows how many there are, and keeps up with it', async () => {
  renderNav();
  await wait(0);
  expect(messagesLinks('Messages, 3 unread')).toHaveLength(2);

  vi.mocked(fetchUnreadCount).mockResolvedValue({ count: 120 });
  await wait(60000);
  expect(messagesLinks('Messages, 99+ unread')).toHaveLength(2);

  vi.mocked(fetchUnreadCount).mockResolvedValue({ count: 0 });
  await wait(60000);
  expect(messagesLinks('Messages')).toHaveLength(2);
  expect(fetchUnreadCount).toHaveBeenCalledTimes(3);
});

test('Only asks while the page is visible, and right away when that was a while ago', async () => {
  renderNav();
  await wait(0);
  setHidden(true);
  await wait(600000);
  expect(fetchUnreadCount).toHaveBeenCalledTimes(1);

  setHidden(false);
  await wait(0);
  expect(fetchUnreadCount).toHaveBeenCalledTimes(2);
  setHidden(true);
  setHidden(false);
  await wait(0);
  expect(fetchUnreadCount).toHaveBeenCalledTimes(2);
});

test('Keeps the last count when the API fails', async () => {
  renderNav();
  await wait(0);
  vi.mocked(fetchUnreadCount).mockRejectedValue(new TypeError('Failed to fetch'));
  await wait(60000);
  vi.mocked(fetchUnreadCount).mockResolvedValue({ statusCode: 500 });
  await wait(60000);
  expect(messagesLinks('Messages, 3 unread')).toHaveLength(2);
});

test('A slow response never replaces a newer count', async () => {
  const request = fc.record({
    /** Undefined when it fails. */
    count: fc.option(fc.integer({ min: 0, max: 99 }), { nil: undefined }),
    /** Which one responds first. */
    speed: fc.nat(),
  });

  await fc.assert(
    fc.asyncProperty(fc.array(request, { minLength: 1, maxLength: 5 }), async (requests) => {
      setUnreadCount(0);
      vi.setSystemTime(Date.now() + 1e6);
      vi.mocked(fetchUnreadCount).mockReset();
      const responses = requests.map(({ count, speed }, index) => {
        let respond = () => {};
        vi.mocked(fetchUnreadCount).mockReturnValueOnce(
          new Promise((resolve, reject) => {
            respond = () => (count === undefined ? reject(new Error()) : resolve({ count }));
          })
        );
        return { count, speed, index, respond };
      });
      renderNav();
      // Looks at the page again before there was any response
      for (let i = 1; i < requests.length; i++) {
        setHidden(true);
        setHidden(false);
      }
      expect(fetchUnreadCount).toHaveBeenCalledTimes(requests.length);

      let newest = { index: -1, count: 0 };
      for (const { count, index, respond } of responses.sort((a, b) => a.speed - b.speed)) {
        await act(async () => respond());
        if (count !== undefined && index > newest.index) newest = { index, count };
        const label = newest.count ? `Messages, ${newest.count} unread` : 'Messages';
        expect(messagesLinks(label)).toHaveLength(2);
      }
    })
  );
});

test('Leaves it to the inbox while that is open', async () => {
  renderNav('/messages');
  await wait(60000);
  expect(fetchUnreadCount).not.toHaveBeenCalled();
  act(() => setUnreadCount(1));
  expect(messagesLinks('Messages, 1 unread')).toHaveLength(2);
});

test.each([
  ['logged out', { user: undefined }],
  ['not known yet', { session: 'checking' }],
])('Does not ask when the user is %s', async (_, Context) => {
  setUnreadCount(2);
  renderNav('/', Context);
  await wait(120000);
  expect(fetchUnreadCount).not.toHaveBeenCalled();
  expect(messagesLinks('Messages')).toHaveLength(2);
});
