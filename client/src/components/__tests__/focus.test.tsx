import { fireEvent, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as fc from 'fast-check';
import { EventMessage, EventType } from 'proto/ipc/ts/messages';
import { comment, meme } from 'utils/fixtures';
import { effects } from 'utils/test-effects';
import { act, screen, waitFor, within } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * What somebody uses can go away, be replaced, or come back much later, when they're somewhere else
 * already. Then the focus has to be somewhere that makes sense, and it can't be taken from them.
 *
 * This is the whole app. Only what is outside of it is fake: the API and the chat server.
 */

type Respond = (request: { url: string; body: any }) => unknown;
const OFFLINE = Symbol('offline');
let api: Record<string, Respond>;

/** Responds only when the test says so. */
const later = () => {
  let respond = (_: unknown) => {};
  const response = new Promise((resolve) => (respond = resolve));
  return { response, respond };
};

const fakeFetch = async (input: string, { method = 'GET', body }: RequestInit = {}) => {
  const url = input.replace(/^.*?(?=\/(?:auth|meme|user|discord)\b)/, '');
  const route = Object.keys(api).find((key) => {
    const [routeMethod, path] = key.split(' ');
    return routeMethod === method && new RegExp(`^${path}$`).test(url);
  });
  const isJson = typeof body === 'string';
  const data = route ? await api[route]({ url, body: isJson ? JSON.parse(body) : body }) : {};
  if (data === OFFLINE) throw new TypeError('Failed to fetch');
  return Response.json(data);
};

class FakeSocket {
  static latest?: FakeSocket;
  readyState = 1;
  onmessage?: (event: { data: Uint8Array }) => void;
  onclose?: (event: { code: number }) => void;
  onopen?: () => void;
  constructor() {
    FakeSocket.latest = this;
  }
  send() {}
  close() {}
}

const me = { id: 1, username: 'me', role: 'USER', status: 'ACTIVE' };
const guest = {};
const post = (id: number, authorId = me.id) => ({
  ...meme,
  id,
  authorId,
  author: { id: authorId, username: authorId === me.id ? 'me' : 'quora' },
  title: `Meme ${id}`,
  url: `https://example.com/${id}.png`,
  comments: [],
  _count: { comments: 0, likes: 0 },
});

const matchMedia = window.matchMedia;
beforeEach(() => {
  api = { 'GET /auth/session': () => me };
  vi.stubGlobal('fetch', fakeFetch);
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('scrollTo', () => {});
  Element.prototype.scrollTo = () => {};
  FakeSocket.latest = undefined;
  effects.delay = 5;
});
afterEach(() => {
  effects.delay = 0;
  vi.useRealTimers();
  window.matchMedia = matchMedia;
});

/** Loads the page, so nothing is left of the one before it. */
const open = async (path: string) => {
  vi.resetModules();
  window.history.pushState(null, '', path);
  const { default: App } = await import('App');
  return render(<App />);
};

const button = (name: string | RegExp) => screen.findByRole('button', { name });
/** With the keyboard, which is who this is about. */
const press = async (element: HTMLElement) => {
  act(() => element.focus());
  await userEvent.keyboard('{Enter}');
};
/** Somewhere else on the page that always stays there. */
const moveOn = () => {
  const link = screen.getByRole('link', { name: 'Skip to content' });
  act(() => link.focus());
  return link;
};
/** Browsers don't focus what is `inert`, jsdom does. */
const expectNotLost = () => {
  expect(document.activeElement).not.toBe(document.body);
  expect(document.activeElement!.closest('[inert]')).toBeNull();
};
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const main = () => screen.getByRole('main');

describe('The feed', () => {
  const openFeed = async (ids: number[]) => {
    api['POST /meme/posts'] = ({ body }) => (body.cursor ? [] : ids.map((id) => post(id)));
    api['PUT /meme/remove/\\d+'] ??= () => ({ success: true });
    const view = await open('/');
    await screen.findByRole('link', { name: `Meme ${ids[0]}` });
    return view;
  };
  const row = (id: number) =>
    within(screen.getByRole('link', { name: `Meme ${id}` }).closest('li') as HTMLElement);
  /** Up to where it's confirmed. */
  const remove = async (id: number) => {
    await press(row(id).getByRole('button', { name: 'Meme menu' }));
    await press(row(id).getByRole('button', { name: 'Remove meme' }));
    await press(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove meme' })
    );
  };
  const link = (id: number) => screen.queryByRole('link', { name: `Meme ${id}` });

  test('Removing posts in any order never loses the focus', async () => {
    const ids = [4, 3, 2, 1];
    await fc.assert(
      fc.asyncProperty(fc.shuffledSubarray(ids, { minLength: 1 }), async (order) => {
        const { unmount } = await openFeed(ids);
        const left = [...ids];
        for (const id of order) {
          await remove(id);
          await waitFor(() => expect(link(id)).toBeNull());
          await noDialog();
          await settle();
          const index = left.indexOf(id);
          left.splice(index, 1);
          expectNotLost();
          // The one that took its place, or the one before it at the end
          const next = left[index] ?? left[index - 1];
          if (next) expect(link(next)).toHaveFocus();
        }
        unmount();
      }),
      { numRuns: 6 }
    );
  }, 60000);

  test.each([
    [3, 2],
    [2, 3],
  ])('Removing %i and %i at the same time leaves the focus in neither', async (...order) => {
    const [first, second] = [later(), later()];
    api['PUT /meme/remove/3'] = () => first.response;
    api['PUT /meme/remove/2'] = () => second.response;
    await openFeed([3, 2, 1]);
    for (const id of order) {
      await remove(id);
      // It still happens, they don't wait for it
      await userEvent.keyboard('{Escape}');
      await noDialog();
    }
    await act(async () => {
      for (const id of [2, 3]) (id === 3 ? first : second).respond({ success: true });
    });
    await waitFor(() => expect(link(3)).toBeNull());
    expect(link(2)).toBeNull();
    await settle();
    expect(link(1)).toHaveFocus();
  });

  test('A slow removal doesn’t take the focus from somebody who moved on', async () => {
    const { response, respond } = later();
    api['PUT /meme/remove/3'] = () => response;
    await openFeed([3, 2, 1]);
    await remove(3);
    await userEvent.keyboard('{Escape}');
    await noDialog();
    const elsewhere = row(1).getByRole('button', { name: /^Like/ });
    act(() => elsewhere.focus());

    await act(async () => respond({ success: true }));
    await waitFor(() => expect(link(3)).toBeNull());
    await settle();
    expect(elsewhere).toHaveFocus();
  });

  test('A removal that fails keeps the post, and cancelling goes back to its menu', async () => {
    api['PUT /meme/remove/\\d+'] = () => OFFLINE;
    await openFeed([2, 1]);
    await remove(2);
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t remove');
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{Escape}');
    await noDialog();
    await settle();
    expect(row(2).getByRole('button', { name: 'Meme menu' })).toHaveFocus();
  });

  test.each([true, false])('Trying again, and moving on meanwhile: %s', async (movesOn) => {
    api['POST /meme/posts'] = () => OFFLINE;
    await open('/');
    const retry = await button('Try again');
    const { response, respond } = later();
    api['POST /meme/posts'] = () => response;
    await press(retry);
    const elsewhere = movesOn && moveOn();
    await act(async () => respond([post(1)]));
    await screen.findByRole('link', { name: 'Meme 1' });
    await settle();
    expectNotLost();
    if (elsewhere) expect(elsewhere).toHaveFocus();
  });
});

describe('A meme on its page', () => {
  const openPost = async (id = 9) => {
    api[`GET /meme/${id}`] ??= () => post(id);
    await open(`/meme/${id}`);
  };
  const remove = async () => {
    await press(await button('Meme menu'));
    await press(await button('Remove meme'));
    await press(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove meme' })
    );
  };

  test('A slow removal is announced, and doesn’t take the focus either', async () => {
    const { response, respond } = later();
    api['PUT /meme/remove/9'] = () => response;
    await openPost();
    await remove();
    await userEvent.keyboard('{Escape}');
    await noDialog();
    const elsewhere = moveOn();
    await act(async () => respond({ success: true }));

    const title = await screen.findByRole('heading', { name: 'Meme removed' });
    expect(title.closest('[role=status]')).not.toBeNull();
    await settle();
    expect(elsewhere).toHaveFocus();
  });

  test.each([true, false])('Saving a comment, and moving on meanwhile: %s', async (movesOn) => {
    const mine = { ...comment, user: { ...comment.user, ...me } };
    api['GET /meme/9'] = () => ({
      ...post(9),
      comments: [mine],
      _count: { comments: 1, likes: 0 },
    });
    const { response, respond } = later();
    api[`PUT /meme/edit/${mine.id}`] = () => response;
    await openPost();
    await press(await button('Edit'));
    await userEvent.type(document.activeElement!, ' indeed');
    await press(await button('Save'));
    const elsewhere = movesOn && moveOn();
    await act(async () => respond({ ...mine, text: `${mine.text} indeed`, edited: true }));
    const edit = await button('Edit');
    await settle();
    expect(elsewhere || edit).toHaveFocus();
  });

  test('Trying again can fail more than once', async () => {
    api['GET /meme/9'] = () => OFFLINE;
    await openPost();
    for (let i = 0; i < 2; i++) {
      await press(await button('Try again'));
      await button('Try again');
      await settle();
      expectNotLost();
    }
    api['GET /meme/9'] = () => post(9);
    await press(await button('Try again'));
    await screen.findByRole('heading', { name: 'Meme 9' });
    expectNotLost();
  });
});

describe('A profile', () => {
  let notify: (() => void) | undefined;
  /** It can take a moment after the posts are there until the end of them is observed. */
  const reachEnd = async () => {
    await waitFor(() => expect(notify).toBeDefined());
    act(() => notify!());
  };
  beforeEach(() => {
    notify = undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private callback: (entries: object[]) => void) {}
        observe(element: Element) {
          // The images have one too
          if (element.matches('[role=status]'))
            notify = () => this.callback([{ isIntersecting: true }]);
        }
        unobserve() {}
        disconnect() {
          notify = undefined;
        }
      }
    );
    api['GET /user/me'] = () => ({
      ...me,
      memes: [post(4), post(3)],
      _count: { memes: 4, likedMemes: 0 },
    });
    api['GET /user/id-1/memes.*'] = () => OFFLINE;
  });
  const link = (id: number) => screen.findByRole('link', { name: `Meme ${id}` });
  const openAndFail = async () => {
    await open('/user/me');
    await link(4);
    await reachEnd();
    return button('Try again');
  };

  test('Trying again continues at the first new post, however often it takes', async () => {
    await openAndFail();
    for (let i = 0; i < 2; i++) {
      await press(await button('Try again'));
      await button('Try again');
      await settle();
      expectNotLost();
    }
    api['GET /user/id-1/memes.*'] = () => [post(2), post(1)];
    await press(await button('Try again'));
    expect(await link(2)).toHaveFocus();
  });

  test('Trying again when the others were removed meanwhile', async () => {
    const retry = await openAndFail();
    api['GET /user/id-1/memes.*'] = () => [];
    await press(retry);
    await waitFor(() => expect(screen.queryByText('More posts won’t load.')).toBeNull());
    await settle();
    expectNotLost();
  });

  test('Older posts don’t take the focus from somebody who moved on', async () => {
    const retry = await openAndFail();
    const { response, respond } = later();
    api['GET /user/id-1/memes.*'] = () => response;
    await press(retry);
    const elsewhere = moveOn();
    await act(async () => respond([post(2), post(1)]));
    await link(1);
    await settle();
    expect(elsewhere).toHaveFocus();
  });
});

describe('Linking Discord', () => {
  const existing = { existing: 'korra', hasPassword: false, email: 'fan@example.com' };

  test('Linking fails, and so does looking again', async () => {
    api['GET /auth/discord/linked'] = () => existing;
    await open('/register/redirect');
    await press(await button('Use this account'));
    api['PUT /auth/discord/link'] = () => OFFLINE;
    api['GET /auth/discord/linked'] = () => OFFLINE;
    await press(await button('Link account'));
    await button('Try again');
    await settle();
    expectNotLost();
  });

  test.each([true, false])('Trying again, and moving on meanwhile: %s', async (movesOn) => {
    api['GET /auth/discord/linked'] = () => OFFLINE;
    await open('/register/redirect');
    const { response, respond } = later();
    const retry = await button('Try again');
    api['GET /auth/discord/linked'] = () => response;
    await press(retry);
    const elsewhere = movesOn && moveOn();
    await act(async () => respond(existing));
    const title = await screen.findByRole('heading', { name: 'Is this your account?' });
    await settle();
    expect(elsewhere || title).toHaveFocus();
  });
});

describe('Messages', () => {
  const conversation = (id: number) => ({
    id,
    convid: `c${id}`,
    username: `user${id}`,
    status: 'ACTIVE',
    unread: 1,
    messages: [
      {
        id,
        convid: `c${id}`,
        from: id,
        to: me.id,
        content: `hello from ${id}`,
        createdAt: new Date(Date.UTC(2024, 0, id)).toISOString(),
        fromSelf: false,
        read: false,
      },
    ],
  });
  const connect = (ids: number[]) =>
    act(async () => {
      const respConvos = { conversations: ids.map(conversation) };
      const event = EventMessage.create({ event: EventType.CONVERSATIONS, respConvos });
      FakeSocket.latest!.onopen?.();
      const respConnect = { content: `{"id": ${me.id}}` };
      const identity = EventMessage.create({ event: EventType.CONNECT, respConnect });
      for (const message of [identity, event])
        FakeSocket.latest!.onmessage!({ data: EventMessage.encode(message).finish() });
    });
  const openInbox = async (ids = [2, 3]) => {
    api['GET /user/messages/recent'] = () => ids.map(conversation);
    api['GET /user/messages/unread'] = () => ({ count: 0 });
    await open('/messages');
    await waitFor(() => expect(FakeSocket.latest?.onmessage).toBeTruthy());
    await connect(ids);
    await screen.findByRole('heading', { name: ids.length ? 'Messages' : 'No messages yet' });
  };
  const box = () => screen.findByRole('textbox', { name: /^Message / });
  const openCard = async (id: number) =>
    press(document.querySelector<HTMLElement>(`[data-conversation="${id}"]`)!);
  /** Until there have been enough attempts to say so. */
  const goOffline = async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (let i = 0; i < 4; i++)
      await act(async () => {
        FakeSocket.latest!.onclose?.({ code: 1006 });
        await vi.advanceTimersByTimeAsync(30000);
      });
    vi.useRealTimers();
    expect(await screen.findByText('Reconnecting…')).toBeInTheDocument();
  };

  test('Opening them doesn’t skip the navigation when nothing had the focus', async () => {
    await openInbox();
    await settle();
    expect(document.body).toHaveFocus();
  });

  test('Losing the connection while writing, and getting it back', async () => {
    await openInbox();
    await openCard(2);
    await userEvent.type(await box(), 'half a sen');
    await goOffline();
    await settle();
    expectNotLost();

    await press(await button('Try again'));
    await connect([2, 3]);
    expect(await box()).toHaveValue('half a sen');
    await settle();
    expect(await box()).toHaveFocus();
  });

  test('Losing the connection doesn’t take the focus from somebody who moved on', async () => {
    await openInbox();
    await openCard(2);
    await box();
    const elsewhere = moveOn();
    await goOffline();
    await settle();
    expect(elsewhere).toHaveFocus();
  });

  test.each(['mouse', 'touch'])('Starting one that is open already: %s', async (pointer) => {
    if (pointer === 'touch')
      window.matchMedia = (query) => ({
        ...matchMedia(query),
        matches: !/pointer: fine/.test(query) && matchMedia(query).matches,
      });
    api['GET /user/exists-user2'] = () => conversation(2);
    await openInbox();
    await openCard(2);
    await box();
    await press(await button('New conversation'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Username' }), 'user2{Enter}');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Username' })).toBeNull());
    await settle();
    // The keyboard of a phone would cover the conversation
    if (pointer === 'touch') {
      expectNotLost();
      expect(await box()).not.toHaveFocus();
    } else expect(await box()).toHaveFocus();
  });
});

describe('Windows', () => {
  test.each(['{Escape}', 'Close'])('A guest closes the login window: %s', async (how) => {
    api['GET /auth/session'] = () => guest;
    api['GET /meme/9'] = () => post(9, 420);
    await open('/meme/9');
    const like = await button(/^Like/);
    // More than once, because what opened it can be another one every time
    for (const opener of [like, await button('Meme menu'), like]) {
      await press(opener);
      if (opener !== like) await press(await button('Log in to report'));
      const dialog = await screen.findByRole('dialog');
      if (how === 'Close') await press(within(dialog).getByRole('button', { name: 'Close' }));
      else await userEvent.keyboard(how);
      await noDialog();
      await settle();
      expect(opener).toHaveFocus();
    }
  });

  test('What opened the window is gone once it closes', async () => {
    api['GET /auth/session'] = () => guest;
    api['GET /meme/9'] = () => post(9, 420);
    await open('/meme/9');
    const like = await button(/^Like/);
    await press(like);
    await screen.findByRole('dialog');
    like.remove();
    await userEvent.keyboard('{Escape}');
    await noDialog();
    await settle();
    expect(main()).toHaveFocus();
  });
});

describe('Settings', () => {
  const links = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      uuid: `${i}`,
      title: `Link ${i}`,
      url: `https://example.com/${i}`,
    }));
  const newest = { uuid: 'new', title: 'Newest', url: 'https://example.com/new' };
  const openSettings = async (count: number) => {
    api['GET /user/profile/settings.*'] = () => ({ ...me, socialMedias: links(count) });
    api['GET /user/.*settings.*'] = api['GET /user/profile/settings.*'];
    await open('/profile/settings');
    await userEvent.type(await screen.findByLabelText('Link title'), newest.title);
    await userEvent.type(screen.getByLabelText('Link URL'), newest.url);
  };

  test('The last link that fits fails first, and is added while they moved on', async () => {
    api['PUT /user/add_social'] = () => OFFLINE;
    await openSettings(5);
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/^Unable to add your link/)).toBeInTheDocument();
    expect(screen.getByLabelText('Link URL')).toHaveFocus();
    expect(screen.getByLabelText('Link URL')).toHaveValue(newest.url);

    const { response, respond } = later();
    api['PUT /user/add_social'] = () => response;
    await userEvent.keyboard('{Enter}');
    const elsewhere = screen.getByLabelText('Display name');
    act(() => elsewhere.focus());
    await act(async () => respond(newest));
    await button('Remove Newest');
    await settle();
    expect(elsewhere).toHaveFocus();
  });

  test('Going from 6 links to 5 and back', async () => {
    api['PUT /user/add_social'] = () => newest;
    api['DELETE /user/delete_social'] = () => ({ success: true });
    await openSettings(5);
    for (let i = 0; i < 2; i++) {
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(document.activeElement).toHaveAccessibleName('Remove Newest'));
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(document.activeElement).toHaveAccessibleName('Remove Link 4'));
      await userEvent.type(await screen.findByLabelText('Link title'), newest.title);
      await userEvent.type(screen.getByLabelText('Link URL'), newest.url);
    }
  });
});

describe('Moderation', () => {
  test('Nothing else is sent while it is busy, also by the other button', async () => {
    api['GET /auth/session'] = () => ({ ...me, role: 'MODERATOR' });
    const { response, respond } = later();
    const show = vi.fn(() => response);
    const hide = vi.fn(() => ({ id: 12 }));
    api['PUT /meme/show_meme'] = show;
    api['PUT /meme/hide_meme'] = hide;
    await open('/employees-only-do-not-enter');
    await userEvent.type(await screen.findByLabelText('Link or number of the meme'), '12');
    await press(await button('Show'));
    await press(await button('Show'));
    await press(await button('Hide'));
    await act(async () => respond(OFFLINE));
    expect(await screen.findByText(/^Couldn’t show meme #12/)).toBeInTheDocument();
    expect(show).toHaveBeenCalledOnce();
    expect(hide).not.toHaveBeenCalled();
    expect(await button('Hide')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(hide).toHaveBeenCalledOnce());
  });
});
