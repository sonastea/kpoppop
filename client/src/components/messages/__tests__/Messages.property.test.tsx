import Messages, { type MessageProps } from 'components/user/Messages';
import {
  fetchOlderMessages,
  fetchRecentConversations,
  findUserIfExists,
} from 'components/messages/MessagesAPI';
import {
  flushConversations,
  getSavedConversations,
  saveConversations,
} from 'components/messages/savedConversations';
import { fetchUserSettings, setShowSeen } from 'components/user/UserAPI';
import * as fc from 'fast-check';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { createMemoryRouter, MemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { shortDate } from 'utils/format';
import { act, cleanup, fireEvent, render, screen, within } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { UserCardProps } from '../UserCard';

vi.mock('components/messages/MessagesAPI');
vi.mock('components/user/UserAPI');

const ME = 1;

const IT_IS_ME = EventMessage.encode(
  EventMessage.create({ event: EventType.CONNECT, respConnect: { content: `{"id": ${ME}}` } })
).finish();

class FakeSocket {
  static latest: FakeSocket;
  /** Events, and messages. */
  sent: EventMessage[] = [];
  raw: Uint8Array[] = [];
  readyState = 1;
  onmessage?: (event: { data: Uint8Array }) => void;
  onclose?: (event: { code: number }) => void;
  onopen?: () => void;
  /** How often it still has to say who the session belongs to, which it does before the rest. */
  unanswered = 1;

  constructor() {
    FakeSocket.latest = this;
  }
  send(data: Uint8Array) {
    // Chat messages are sent as is, and start with another byte than events
    if (data[0] === 8) {
      const event = EventMessage.decode(data);
      this.sent.push(event);
      if (event.event === EventType.CONNECT) this.unanswered++;
    } else this.raw.push(data);
  }
  close() {}
  receive(data: Uint8Array) {
    for (; this.unanswered; this.unanswered--) act(() => this.onmessage?.({ data: IT_IS_ME }));
    act(() => this.onmessage?.({ data }));
  }
}

/** The same message always has the same id. */
const ids = new Map<string, number>();
const idOf = (key: string) => {
  if (!ids.has(key)) ids.set(key, ids.size + 1);
  return ids.get(key)!;
};

const message = (user: number, fromSelf: boolean, content: string, day: number) =>
  ({
    // Later ones are higher, like in the database
    id: day * 1_000_000 + idOf([user, fromSelf, content, day].join()),
    convid: `c${user}`,
    from: fromSelf ? ME : user,
    to: fromSelf ? user : ME,
    content,
    createdAt: new Date(Date.UTC(2024, 0, day, 12)).toISOString(),
    fromSelf,
    read: false,
  }) as MessageProps;

const conversation = (user: number): UserCardProps => ({
  id: user,
  convid: `c${user}`,
  username: `user${user}`,
  status: 'ACTIVE',
  unread: 0,
  messages: [message(user, false, `hello from ${user}`, 1)],
});

/** What this tab had before it was opened again. */
const saveInbox = (conversations: UserCardProps[]) => {
  saveConversations(ME, conversations);
  flushConversations();
};

const card = (user: number) =>
  screen
    .getAllByRole('listitem')
    .find((item) => item.querySelector('span')?.textContent === `user${user}`)!;

const markedAsRead = () =>
  FakeSocket.latest.sent
    .filter(({ event }) => event === EventType.MARK_AS_READ)
    .map(({ reqRead }) => reqRead);

/** The chat server has marked everything in it as read. */
const confirmRead = (user: number) => {
  const respRead = { convid: `c${user}`, to: ME, from: user, unread: 0, read: true, lastId: 0 };
  receiveEvent({ event: EventType.MARK_AS_READ, respRead });
};
const receiveEvent = (event: Partial<EventMessage>) =>
  FakeSocket.latest.receive(EventMessage.encode(EventMessage.create(event)).finish());

// jsdom has no layout: every message is as high as this, and ten of them fit in the list
const HEIGHT = 50;
Object.defineProperties(HTMLUListElement.prototype, {
  scrollHeight: {
    get(this: HTMLElement) {
      return this.children.length * HEIGHT;
    },
  },
  clientHeight: { value: 10 * HEIGHT },
});

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
  Element.prototype.scrollTo = () => {};
  // Tests that need these say so, it's the chat server that has all of them
  vi.mocked(fetchRecentConversations).mockReset().mockResolvedValue({ statusCode: 403 });
  // An older API doesn't have the setting, tests that need it say so
  vi.mocked(fetchUserSettings).mockReset().mockResolvedValue({});
  vi.mocked(setShowSeen).mockReset();
  // Tests with older messages say so
  vi.mocked(fetchOlderMessages).mockReset().mockResolvedValue([]);
});

test('Cards show the latest message, and only the open chat is marked as read', async () => {
  const users = [2, 3, 4];
  const incoming = fc.record({ user: fc.constantFrom(...users), fromSelf: fc.boolean() });

  await fc.assert(
    fc.property(
      fc.option(fc.constantFrom(...users)),
      fc.array(incoming, { minLength: 1, maxLength: 6 }),
      (openUser, messages) => {
        localStorage.setItem('userID', `${ME}`);
        render(<Messages />, { wrapper: MemoryRouter });
        const respConvos = {
          conversations: users.map((user) => ({ ...conversation(user), unread: 1 })),
        };
        FakeSocket.latest.receive(
          EventMessage.encode({ event: EventType.CONVERSATIONS, respConvos }).finish()
        );
        if (openUser) fireEvent.click(card(openUser));
        const readUpTo = (lastId: number) => ({
          ...{ convid: `c${openUser}`, to: ME, from: openUser },
          lastId,
        });
        const expectedRead = openUser ? [readUpTo(conversation(openUser).messages[0].id)] : [];
        expect(markedAsRead()).toEqual(expectedRead);
        if (openUser) confirmRead(openUser);

        const unread = new Map(users.map((user) => [user, user === openUser ? 0 : 1]));
        for (const [index, { user, fromSelf }] of messages.entries()) {
          const latest = message(user, fromSelf, `message ${index}`, index + 2);
          FakeSocket.latest.receive(Message.encode(latest).finish());

          if (!fromSelf && user === openUser) expectedRead.push(readUpTo(latest.id));
          expect(markedAsRead()).toEqual(expectedRead);

          if (fromSelf) unread.set(user, 0);
          else if (user !== openUser) unread.set(user, unread.get(user)! + 1);
          const date = shortDate(latest.createdAt);
          const count = unread.get(user) ? `${unread.get(user)} unread` : '';
          expect(card(user)).toHaveTextContent(
            `user${user}${date}${fromSelf ? 'You: ' : ''}${latest.content}${count}`
          );
        }
      }
    )
  );
});

const setReducedMotion = (isReduced: boolean) => {
  const original = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...original(query),
    matches: /reduced-motion/.test(query) ? isReduced : original(query).matches,
  }));
};

/** Opens the inbox with these conversations. */
const openInbox = (users: number[]) => {
  localStorage.setItem('userID', `${ME}`);
  render(<Messages />, { wrapper: MemoryRouter });
  receiveConversations(users.map(conversation));
};
const receiveConversations = (conversations: UserCardProps[]) =>
  FakeSocket.latest.receive(
    EventMessage.encode({ event: EventType.CONVERSATIONS, respConvos: { conversations } }).finish()
  );
const box = () => screen.getByRole('textbox', { name: /^Message / });
const write = (text: string) => fireEvent.change(box(), { target: { value: text } });
const unsent = () => screen.queryAllByRole('button', { name: 'Unable to send' });
const pick = (name: string) => {
  fireEvent.click(unsent()[0]);
  fireEvent.click(screen.getByRole('button', { name }));
};
const pressEnter = () => fireEvent.keyDown(box(), { code: 'Enter' });

test('What is being written stays with who it is for', () => {
  openInbox([2, 3]);
  fireEvent.click(card(2));
  write('only for 2');
  fireEvent.click(card(3));
  expect(box()).toHaveValue('');
  write('only for 3');
  fireEvent.click(card(2));
  expect(box()).toHaveValue('only for 2');
});

test('The box says who the message is for', () => {
  openInbox([2]);
  fireEvent.click(card(2));
  expect(box()).toHaveAccessibleName('Message user2');
});

test('A message shows right away, is sent once, and keeps what is written after it', () => {
  openInbox([2, 3]);
  fireEvent.click(card(2));
  const before = FakeSocket.latest.raw.length;
  write('hi');
  pressEnter();
  pressEnter();
  const sent = FakeSocket.latest.raw.slice(before);
  expect(sent.map((data) => Message.decode(data))).toMatchObject([
    { to: 2, content: 'hi', convid: 'c2' },
  ]);
  expect(screen.getByText('Sending…')).toBeInTheDocument();

  write('next');
  FakeSocket.latest.receive(Message.encode(message(2, true, 'hi', 2)).finish());
  expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
  expect(box()).toHaveValue('next');
});

test.each([true, false])('Notes to yourself slide over once, reduced motion: %s', (matches) => {
  setReducedMotion(matches);
  const animate = vi.spyOn(Element.prototype, 'animate');
  try {
    openInbox([ME, 2]);
    fireEvent.click(card(ME));
    // From another device, so it was never on the other side
    FakeSocket.latest.receive(Message.encode(message(ME, true, 'elsewhere', 2)).finish());
    expect(animate).not.toHaveBeenCalled();

    write('note');
    pressEnter();
    FakeSocket.latest.receive(Message.encode(message(ME, true, 'note', 3)).finish());
    expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.contexts[0]).toHaveTextContent('note');
    const [keyframe] = animate.mock.calls[0][0] as Keyframe[];
    expect('transform' in keyframe).toBe(!matches);

    fireEvent.click(card(2));
    write('hi');
    pressEnter();
    const saved = { ...message(2, true, 'hi', 4), fromSelf: false };
    FakeSocket.latest.receive(Message.encode(saved).finish());
    expect(animate).toHaveBeenCalledOnce();
  } finally {
    vi.restoreAllMocks();
  }
});

test('Only a message that just came in is animated', () => {
  openInbox([2]);
  fireEvent.click(card(2));
  const list = screen.getByRole('list', { name: 'Conversation with user2' });
  const isAnimated = (text: string) => !!within(list).getByText(text).closest('.animate-bubble');
  const receive = (content: string, day: number) =>
    FakeSocket.latest.receive(Message.encode(message(2, false, content, day)).finish());

  receive('first', 2);
  receive('second', 3);
  // Also once there is another one, which would stop it halfway
  expect(isAnimated('first')).toBe(true);
  expect(isAnimated('second')).toBe(true);
  expect(isAnimated('hello from 2')).toBe(false);
});

test('Tells how many messages came in while reading older ones, and goes there', () => {
  openInbox([2]);
  receiveConversations([
    {
      ...conversation(2),
      messages: Array.from({ length: 40 }, (_, i) => message(2, false, `number ${i}.`, 1)),
    },
  ]);
  fireEvent.click(card(2));
  const list = screen.getByRole('list', { name: 'Conversation with user2' });
  const button = screen.getByText('Go to the latest message').closest('button')!;
  const receive = (fromSelf: boolean, content: string) =>
    FakeSocket.latest.receive(
      Message.encode({ ...message(2, fromSelf, content, 2), fromSelf: false }).finish()
    );
  expect(button).toHaveAttribute('inert');
  receive(false, 'followed');
  expect(button).toHaveAttribute('inert');

  fireEvent.scroll(list);
  list.scrollTop = 900;
  fireEvent.scroll(list);
  expect(button).not.toHaveAttribute('inert');
  expect(button).not.toHaveTextContent('unread');
  receive(false, 'one');
  receive(false, 'two');
  // From another device
  receive(true, 'mine');
  expect(button).toHaveTextContent('2 unread');
  expect(list.scrollTop).toBe(900);

  fireEvent.click(button);
  expect(list.scrollTop).toBe(list.scrollHeight);
  expect(button).toHaveAttribute('inert');
  expect(button).not.toHaveTextContent('unread');
});

test('An answer to somebody new goes to them', () => {
  openInbox([2]);
  FakeSocket.latest.receive(
    Message.encode({ ...message(5, false, 'hello', 2), fromUser: 'user5' }).finish()
  );
  fireEvent.click(card(5));
  write('hi');
  pressEnter();
  expect(Message.decode(FakeSocket.latest.raw.slice(-1)[0])).toMatchObject({
    to: 5,
    convid: 'c5',
    content: 'hi',
  });
});

test('A message of your own is not unread after closing the conversation', () => {
  openInbox([2]);
  fireEvent.click(card(2));
  write('hi');
  pressEnter();
  fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
  FakeSocket.latest.receive(
    Message.encode({ ...message(2, true, 'hi', 2), fromSelf: false }).finish()
  );
  expect(card(2)).toHaveTextContent(/hi$/);
});

test('Say so when the chat keeps failing, and let people try again', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    openInbox([2]);
    fireEvent.click(card(2));
    write('not sent yet');
    for (let i = 0; i < 4; i++) {
      act(() => FakeSocket.latest.onclose?.({ code: 1006 }));
      act(() => vi.advanceTimersByTime(30000));
    }
    const failed = FakeSocket.latest;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(FakeSocket.latest).not.toBe(failed);

    act(() => FakeSocket.latest.onopen?.());
    receiveConversations([conversation(2)]);
    expect(box()).toHaveValue('not sent yet');
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

describe('Without a connection', () => {
  const fail = (times: number) => {
    for (let i = 0; i < times; i++) {
      const failed = FakeSocket.latest;
      act(() => failed.onclose?.({ code: 1006 }));
      // Only until the next attempt, as that one doesn't have forever either
      for (let second = 0; second < 30 && FakeSocket.latest === failed; second++)
        act(() => vi.advanceTimersByTime(1000));
    }
  };
  // Not what only screen readers hear about it
  const bar = (text: string) =>
    screen.getByText(text, { ignore: '[role=status]' }).closest('.grid-rows-\\[1fr\\]');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    openInbox([2]);
    fireEvent.click(card(2));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('What was not sent stays on the screen, until it works again', () => {
    write('hi');
    pressEnter();
    fail(1);
    expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
    fail(3);
    expect(bar('Reconnecting…')).toBeInTheDocument();
    expect(screen.getByText('hello from 2', { selector: 'p' })).toBeInTheDocument();
    expect(unsent()).toHaveLength(1);

    receiveConversations([conversation(2)]);
    expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(bar('Connected again')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Connected again');
    act(() => vi.advanceTimersByTime(2000));
    expect(bar('Connected again')).not.toBeInTheDocument();
  });

  test('Says so when it stops trying, and tries again when you say so', () => {
    fail(11);
    expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
    expect(bar('Not connected')).toBeInTheDocument();
    const failed = FakeSocket.latest;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(FakeSocket.latest).not.toBe(failed);
    expect(bar('Reconnecting…')).toBeInTheDocument();
  });

  test('What it says is never older than the connection', () => {
    const says = () => screen.getByRole('status');
    fail(4);
    expect(says()).toHaveTextContent('Connection lost. Reconnecting…');
    receiveConversations([conversation(2)]);
    expect(bar('Connected again')).toBeInTheDocument();
    act(() => FakeSocket.latest.onclose?.({ code: 1006 }));
    expect(bar('Connected again')).not.toBeInTheDocument();
    expect(says()).toBeEmptyDOMElement();
    fail(11);
    expect(says()).toHaveTextContent('Not connected');
  });

  test('The focus stays where it is, and is never lost with the button', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('message', 'username', 'button'),
        fc.boolean(),
        (focused, clicks) => {
          cleanup();
          openInbox([2]);
          fireEvent.click(card(2));
          fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
          fail(4);
          const button = screen.getByRole('button', { name: 'Try again' });
          const element = {
            message: box(),
            username: screen.getByLabelText('Username'),
            button,
          }[focused];
          act(() => element.focus());
          if (clicks) fireEvent.click(button);
          expect(element).toHaveFocus();
          receiveConversations([conversation(2)]);
          if (focused === 'button') expect(document.body).not.toHaveFocus();
          else expect(element).toHaveFocus();
        }
      )
    );
  });

  test('A username that is being written stays, also without any conversations', () => {
    cleanup();
    openInbox([]);
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
    const username = screen.getByLabelText('Username');
    fireEvent.change(username, { target: { value: 'nayeon' } });
    fail(4);
    expect(username).toBeInTheDocument();
    receiveConversations([]);
    expect(screen.getByLabelText('Username')).toBe(username);
    expect(username).toHaveValue('nayeon');
  });
});

test.each(['cancels', 'opens another one'])('Nobody is opened after somebody %s', async (then) => {
  openInbox([2, 3]);
  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'user4' } });
  let respond = (_: UserCardProps) => {};
  vi.mocked(findUserIfExists).mockReturnValue(new Promise((resolve) => (respond = resolve)));
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  if (then === 'cancels')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel new conversation' }));
  else fireEvent.click(card(3));
  // While the field is still on its way out
  await act(async () => respond(conversation(4)));
  expect(screen.queryByRole('heading', { name: 'user4' })).not.toBeInTheDocument();
  if (then !== 'cancels') expect(box()).toHaveAccessibleName('Message user3');
  // It can be the same field, when it didn't have the time to go away
  fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
  expect(screen.getByRole('button', { name: 'Start' })).toHaveAttribute('aria-busy', 'false');
});

test('Deleting one that was not sent only moves what was above it', async () => {
  vi.useFakeTimers();
  setReducedMotion(false);
  const { ResizeObserver } = window;
  let resize = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  /** How many there is space for, which is less once somebody writes more. */
  let fits = 10;
  // At the end of the list, as there are only a few
  const offsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop')!;
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get(this: HTMLElement) {
      const rows = [...(this.parentElement?.children ?? [])];
      return (fits - rows.length + rows.indexOf(this)) * HEIGHT;
    },
  });
  try {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.nat(), fc.nat(2), (count, seed, lines) => {
        cleanup();
        fits = 10;
        sessionStorage.clear();
        openInbox([2]);
        fireEvent.click(card(2));
        for (let i = 0; i < count; i++) {
          write(`unsent ${i}`);
          pressEnter();
        }
        act(() => vi.advanceTimersByTime(10000));
        fits -= lines;
        resize();
        const index = seed % count;
        const row = screen.getByText(`unsent ${index}`).closest('li')!;
        const rows = [...row.parentElement!.children];
        const above = rows.slice(0, rows.indexOf(row));
        const animate = vi.spyOn(Element.prototype, 'animate').mockClear();
        fireEvent.click(unsent()[index]);
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(animate.mock.contexts).toEqual(above);
        for (const [keyframes] of animate.mock.calls)
          expect(keyframes).toMatchObject([{ transform: `translateY(-${HEIGHT}px)` }, {}]);
      })
    );
  } finally {
    vi.stubGlobal('ResizeObserver', ResizeObserver);
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', offsetTop);
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

describe('A message that the server did not confirm', () => {
  const now = () => new Date().toISOString();
  const history = conversation(2).messages;
  const saved = { ...message(2, true, 'hi', 1), createdAt: now() };
  const chats = (after: number) =>
    FakeSocket.latest.raw.slice(after).filter((data) => {
      try {
        return Message.decode(data).content === 'hi';
      } catch {
        return false;
      }
    });

  beforeEach(() => {
    vi.useFakeTimers();
    openInbox([2]);
    fireEvent.click(card(2));
    for (let i = 0; i < 2; i++) {
      write('hi');
      pressEnter();
    }
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('only goes away once for each one that was saved', () => {
    receiveConversations([{ ...conversation(2), messages: [...history, saved] }]);
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
    // Hearing about the same ones again doesn't mean that another one was saved
    receiveConversations([{ ...conversation(2), messages: [...history, saved] }]);
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
  });

  test('shakes once it fails, and says right away that it is sent again', () => {
    const shaking = () => document.querySelectorAll('.motion-safe\\:animate-shake');
    expect(shaking()).toHaveLength(0);
    act(() => vi.advanceTimersByTime(10000));
    expect(shaking()).toHaveLength(2);
    // Not the last one, which doesn't say so the first time
    pick('Send again');
    expect(shaking()).toHaveLength(1);
    expect(screen.getByText('Sending…').closest('p')).not.toHaveClass('[animation-delay:700ms]');

    // Opening the conversation isn't when it failed
    fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
    fireEvent.click(card(2));
    expect(unsent()).toHaveLength(1);
    expect(shaking()).toHaveLength(0);
  });

  test('is only sent again when it was not saved', () => {
    act(() => vi.advanceTimersByTime(10000));
    const before = FakeSocket.latest.raw.length;
    pick('Send again');
    expect(box()).toHaveFocus();
    pick('Send again');
    expect(chats(before)).toHaveLength(0);

    receiveConversations([{ ...conversation(2), messages: [...history, saved] }]);
    expect(chats(before)).toHaveLength(1);
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
  });
});

describe('A message that was not confirmed before loading the page again', () => {
  const mine = (day: number) => message(2, true, 'hi', day);
  const inboxWith = (...messages: MessageProps[]) =>
    receiveConversations([
      { ...conversation(2), messages: [...conversation(2).messages, ...messages] },
    ]);
  const sent = () =>
    FakeSocket.latest.raw.flatMap((data) => {
      const { content } = Message.decode(data);
      return content === 'hi' ? [content] : [];
    }).length;
  const say = () => {
    write('hi');
    pressEnter();
  };
  const receive = (message: MessageProps) =>
    FakeSocket.latest.receive(Message.encode({ ...message, fromSelf: false }).finish());
  let page: ReturnType<typeof render>;
  const load = () => {
    page = render(<Messages />, { wrapper: MemoryRouter });
  };
  const reload = () => {
    fireEvent(window, new Event('pagehide'));
    page.unmount();
    load();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    localStorage.setItem('userID', `${ME}`);
    load();
    inboxWith();
    fireEvent.click(card(2));
  });
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  test('is still there, and only sent again when you say so', () => {
    say();
    reload();
    inboxWith();
    fireEvent.click(card(2));
    expect(screen.getByText('Sending…')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10000));
    expect(sent()).toBe(0);
    expect(card(2)).toHaveTextContent('Unable to send');

    pick('Send again');
    expect(sent()).toBe(0);
    inboxWith();
    expect(sent()).toBe(1);
    receive(mine(2));
    expect(card(2)).toHaveTextContent('You: hi');
    reload();
    inboxWith(mine(2));
    expect(card(2)).toHaveTextContent('You: hi');
    act(() => vi.advanceTimersByTime(10000));
    expect(card(2)).not.toHaveTextContent('Unable to send');
  });

  test('still says that it failed right after that, and is not sent after being offline', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    say();
    act(() => vi.advanceTimersByTime(10000));
    act(() => FakeSocket.latest.onclose?.({ code: 1006 }));
    say();
    reload();
    expect(card(2)).toHaveTextContent('Unable to send');
    inboxWith();
    fireEvent.click(card(2));
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
    expect(unsent()).toHaveLength(1);
    expect(sent()).toBe(0);
  });

  test('goes away once for each one that turns out to be saved', () => {
    receive(mine(2)); // Said before, it isn't about these
    say();
    say();
    reload();
    inboxWith(mine(2), mine(3));
    fireEvent.click(card(2));
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
    inboxWith(mine(2), mine(3));
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
    // Saved after all
    receive(mine(4));
    expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
  });

  test('is not mistaken for another one that came in before the inbox', () => {
    say();
    say();
    reload();
    receive(mine(2));
    inboxWith(mine(2));
    fireEvent.click(card(2));
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
  });

  test('is not lost when nobody knows what was there', () => {
    say();
    page.unmount();
    sessionStorage.removeItem('conversations');
    load();
    inboxWith(mine(2));
    fireEvent.click(card(2));
    expect(screen.getByText('Sending…')).toBeInTheDocument();
  });

  test('can be deleted, and does not come back', () => {
    say();
    act(() => vi.advanceTimersByTime(10000));
    pick('Delete');
    expect(box()).toHaveFocus();
    expect(screen.queryByText('hi')).not.toBeInTheDocument();
    reload();
    inboxWith();
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.queryByText(/Unable to send/)).not.toBeInTheDocument();
  });
});

describe('Before the chat server responds', () => {
  test('Shows the latest messages, and all of them after that', async () => {
    localStorage.setItem('userID', `${ME}`);
    vi.mocked(fetchRecentConversations).mockResolvedValue([conversation(2), conversation(3)]);
    render(<Messages />, { wrapper: MemoryRouter });
    await act(async () => {});
    fireEvent.click(card(2));
    expect(screen.getAllByText('hello from 2')).toHaveLength(2);

    const older = message(2, false, 'from long ago', 0);
    receiveConversations([
      { ...conversation(2), messages: [older, ...conversation(2).messages] },
      conversation(3),
    ]);
    expect(screen.getByText('from long ago')).toBeInTheDocument();
  });

  test('Does not replace what the chat server said with an older response', async () => {
    let respond = (_: UserCardProps[]) => {};
    vi.mocked(fetchRecentConversations).mockReturnValue(
      new Promise((resolve) => (respond = resolve))
    );
    openInbox([2, 3]);
    await act(async () => respond([conversation(2)]));
    expect(card(3)).toBeInTheDocument();
  });

  test('Shows what this tab had, but only connects once the session is checked', () => {
    localStorage.setItem('userID', `${ME}`);
    saveInbox([conversation(2)]);
    const connections = vi.fn();
    vi.stubGlobal(
      'WebSocket',
      class extends FakeSocket {
        constructor() {
          super();
          connections();
        }
      }
    );
    render(<Messages />, { wrapper: MemoryRouter, Context: { session: 'checking' } });
    expect(card(2)).toBeInTheDocument();
    fireEvent.click(card(2));
    write('hi');
    pressEnter();
    expect(screen.getByText('Sending…')).toBeInTheDocument();
    expect(connections).not.toHaveBeenCalled();
    expect(fetchRecentConversations).not.toHaveBeenCalled();
  });

  test.each([
    ['somebody else logged in', '9'],
    ['they logged out in another tab', null],
  ])('Does not show what this tab had when %s', (_, userID) => {
    saveInbox([conversation(2)]);
    if (userID) localStorage.setItem('userID', userID);
    render(<Messages />, { wrapper: MemoryRouter, Context: { session: 'checking' } });
    expect(screen.queryByText('user2')).not.toBeInTheDocument();
  });

  test('A message waits for it, and is sent once even when you said the same before', () => {
    localStorage.setItem('userID', `${ME}`);
    saveInbox([conversation(2)]);
    render(<Messages />, { wrapper: MemoryRouter });
    fireEvent.click(card(2));
    const before = FakeSocket.latest.raw.length;
    write('hi');
    pressEnter();
    expect(FakeSocket.latest.raw).toHaveLength(before);

    // Sent from a phone, after this tab had them
    const other = message(2, true, 'hi', 2);
    const messages = [...conversation(2).messages, other];
    receiveConversations([{ ...conversation(2), messages }]);
    const sent = FakeSocket.latest.raw.slice(before).map((data) => Message.decode(data));
    expect(sent).toMatchObject([{ content: 'hi', convid: 'c2', to: 2 }]);
    expect(screen.getByText('Sending…')).toBeInTheDocument();
  });
});

test('Opening a card while connecting does not fail, and marks it as read afterwards', () => {
  localStorage.setItem('userID', `${ME}`);
  const unread = { ...conversation(2), unread: 1 };
  saveInbox([unread]);
  render(<Messages />, { wrapper: MemoryRouter });
  FakeSocket.latest.readyState = 0;
  fireEvent.click(card(2));
  expect(FakeSocket.latest.sent).toHaveLength(0);

  FakeSocket.latest.readyState = 1;
  receiveConversations([unread]);
  const lastId = unread.messages[0].id;
  expect(markedAsRead()).toEqual([{ convid: 'c2', to: ME, from: 2, lastId }]);
});

test.each(['leaving the page', 'hiding the tab', 'reloading'])('Saves the inbox when %s', (how) => {
  localStorage.setItem('userID', `${ME}`);
  const { unmount } = render(<Messages />, { wrapper: MemoryRouter });
  receiveConversations([conversation(2)]);
  expect(getSavedConversations(ME)).toBeUndefined();

  if (how === 'leaving the page') unmount();
  else if (how === 'hiding the tab') fireEvent(document, new Event('visibilitychange'));
  else fireEvent(window, new Event('pagehide'));
  expect(getSavedConversations(ME)).toMatchObject([{ convid: 'c2' }]);
});

test('Stays on the screen while reconnecting', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    openInbox([2]);
    fireEvent.click(card(2));
    act(() => FakeSocket.latest.onclose?.({ code: 1006 }));
    write('hi');
    pressEnter();
    act(() => vi.advanceTimersByTime(1000));
    act(() => FakeSocket.latest.onopen?.());
    receiveConversations([conversation(2)]);
    expect(Message.decode(FakeSocket.latest.raw.slice(-1)[0])).toMatchObject({ content: 'hi' });
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

const listOf = (user: number) =>
  screen.getByRole('list', { name: `Conversation with user${user}` });
/** Without what is above and below the messages. */
const shownIn = (list: HTMLElement) =>
  [...list.querySelectorAll('li:not([aria-hidden])')].filter(
    // Not the one for loading older ones, or who the conversation is with
    (item) =>
      !item.querySelector('[role=status]') && !/where your chat starts/.test(item.textContent!)
  );
const scrollTo = (list: HTMLElement, top: number) => {
  // Browsers also say so when it was a script that scrolled
  fireEvent.scroll(list);
  list.scrollTop = top;
  fireEvent.scroll(list);
};

test('Only shows the latest messages of a long conversation, until scrolling up', () => {
  localStorage.setItem('userID', `${ME}`);
  render(<Messages />, { wrapper: MemoryRouter });
  const messages = Array.from({ length: 120 }, (_, i) => message(2, false, `number ${i}.`, 1));
  receiveConversations([{ ...conversation(2), messages }]);
  fireEvent.click(card(2));
  const list = screen.getByRole('list', { name: 'Conversation with user2' });
  const shown = () => shownIn(list).length;
  expect(shown()).toBe(50);
  expect(list).toHaveTextContent('number 119.');
  expect(list).not.toHaveTextContent('number 69.');

  scrollTo(list, 0);
  expect(shown()).toBe(100);
  expect(list).toHaveTextContent('number 20.');
  scrollTo(list, 0);
  expect(shown()).toBe(120);

  // The oldest ones stay when a new one comes in
  FakeSocket.latest.receive(Message.encode(message(2, false, 'new', 2)).finish());
  expect(shown()).toBe(121);
});

describe('Older messages', () => {
  /** Messages with these ids, up to and including the last one. */
  const range = (from: number, to: number): MessageProps[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({
      ...message(2, false, `number ${from + i}.`, 1),
      id: from + i,
    }));
  const inbox = (messages: MessageProps[], unread = 0) =>
    receiveConversations([{ ...conversation(2), messages, unread }]);
  const open = (messages: MessageProps[]) => {
    localStorage.setItem('userID', `${ME}`);
    render(<Messages />, { wrapper: MemoryRouter });
    inbox(messages);
    fireEvent.click(card(2));
  };
  const list = () => listOf(2);
  const numbers = () =>
    shownIn(list()).map((item) => Number(/number (\d+)\./.exec(item.textContent!)?.[1]));
  const numbersFrom = (from: number, to: number) => range(from, to).map(({ id }) => id);

  /** Responds when the test says so. */
  const defer = () => {
    let respond = (_: MessageProps[]) => {};
    let fail = () => {};
    vi.mocked(fetchOlderMessages).mockReturnValueOnce(
      new Promise((resolve, reject) => {
        respond = resolve;
        fail = () => reject(new Error());
      })
    );
    return {
      respond: (messages: MessageProps[]) => act(async () => respond(messages)),
      fail: () => act(async () => fail()),
    };
  };

  test('Load when scrolling up, until there are no more', async () => {
    open(range(101, 150));
    expect(fetchOlderMessages).not.toHaveBeenCalled();

    const first = defer();
    // Before it renders
    act(() => {
      scrollTo(list(), 100);
      scrollTo(list(), 90);
    });
    expect(fetchOlderMessages).toHaveBeenCalledExactlyOnceWith('c2', 101);
    expect(screen.getByText('Loading older messages')).toBeInTheDocument();
    expect(list().scrollTop).toBe(90);

    const oldest = screen.getByText('number 101.');
    await first.respond(range(51, 100));
    expect(numbers()).toEqual(numbersFrom(51, 150));
    expect(screen.queryByText('Loading older messages')).not.toBeInTheDocument();
    // What somebody was reading is still in the same place, in the same element
    expect(list().scrollTop).toBe(90 + 50 * HEIGHT);
    expect(screen.getByText('number 101.')).toBe(oldest);

    const second = defer();
    scrollTo(list(), 0);
    expect(fetchOlderMessages).toHaveBeenLastCalledWith('c2', 51);
    await second.respond(range(41, 50));
    expect(numbers()).toEqual(numbersFrom(41, 150));
    expect(list().scrollTop).toBe(10 * HEIGHT);

    scrollTo(list(), 0);
    expect(fetchOlderMessages).toHaveBeenCalledTimes(2);
  });

  test('Load once a conversation is opened, while the chat server has not responded', async () => {
    localStorage.setItem('userID', `${ME}`);
    const latest = { ...conversation(2), messages: range(200, 200) };
    vi.mocked(fetchRecentConversations).mockResolvedValue([latest, conversation(3)]);
    render(<Messages />, { wrapper: MemoryRouter });
    await act(async () => {});
    expect(fetchOlderMessages).not.toHaveBeenCalled();

    const older = defer();
    fireEvent.click(card(2));
    expect(fetchOlderMessages).toHaveBeenCalledExactlyOnceWith('c2', 200);
    await older.respond(range(150, 199));
    expect(numbers()).toEqual(numbersFrom(150, 200));

    // The same ones, and one that came in meanwhile
    receiveConversations([{ ...conversation(2), messages: range(152, 201) }]);
    expect(numbers()).toEqual(numbersFrom(152, 201));
    scrollTo(list(), 0);
    expect(numbers()).toEqual(numbersFrom(150, 201));
  });

  test('Are left out when the chat server was faster', async () => {
    localStorage.setItem('userID', `${ME}`);
    const latest = { ...conversation(2), messages: range(200, 200) };
    vi.mocked(fetchRecentConversations).mockResolvedValue([latest]);
    render(<Messages />, { wrapper: MemoryRouter });
    await act(async () => {});
    const older = defer();
    fireEvent.click(card(2));
    inbox(range(191, 200));
    await older.respond(range(150, 199));
    expect(numbers()).toEqual(numbersFrom(191, 200));
  });

  test('Do not move the messages when there turn out to be none', async () => {
    open(range(1, 50));
    const { respond } = defer();
    scrollTo(list(), 200);
    const height = list().scrollHeight;
    await respond([]);
    expect(list().scrollTop).toBe(200);
    expect(list().scrollHeight).toBe(height);
    scrollTo(list(), 0);
    expect(fetchOlderMessages).toHaveBeenCalledOnce();
  });

  test('Are not asked for when the inbox has fewer than it can have', () => {
    open(range(1, 49));
    scrollTo(list(), 0);
    expect(fetchOlderMessages).not.toHaveBeenCalled();
  });

  test('Are shown from the inbox first when that has all of them', async () => {
    open(range(1, 120));
    scrollTo(list(), 0);
    expect(numbers()).toEqual(numbersFrom(21, 120));
    expect(fetchOlderMessages).not.toHaveBeenCalled();

    scrollTo(list(), 0);
    expect(numbers()).toEqual(numbersFrom(1, 120));
    await act(async () => scrollTo(list(), 0));
    expect(fetchOlderMessages).toHaveBeenCalledExactlyOnceWith('c2', 1);
    await act(async () => scrollTo(list(), 0));
    expect(fetchOlderMessages).toHaveBeenCalledOnce();
    expect(numbers()).toEqual(numbersFrom(1, 120));
  });

  test('Are not asked for while their ids are unknown', () => {
    open(range(1, 60).map((message) => ({ ...message, id: 0 })));
    scrollTo(list(), 0);
    scrollTo(list(), 0);
    expect(numbers()).toEqual(numbersFrom(1, 60));
    expect(fetchOlderMessages).not.toHaveBeenCalled();
  });

  test('Load without scrolling when the messages do not fill the list', async () => {
    const { respond } = defer();
    openInbox([3]);
    // The first one of a conversation that wasn't in the inbox
    FakeSocket.latest.receive(Message.encode({ ...range(9, 9)[0], fromUser: 'user2' }).finish());
    fireEvent.click(card(2));
    expect(fetchOlderMessages).toHaveBeenCalledExactlyOnceWith('c2', 9);
    await respond(range(1, 8));
    expect(numbers()).toEqual(numbersFrom(1, 9));
    expect(fetchOlderMessages).toHaveBeenCalledOnce();
  });

  test('Stay after reconnecting when nothing is missing in between', async () => {
    vi.mocked(fetchOlderMessages).mockResolvedValueOnce(range(41, 50));
    open(range(51, 100));
    await act(async () => scrollTo(list(), 0));
    scrollTo(list(), 300);
    inbox(range(61, 110));
    expect(numbers()).toEqual(numbersFrom(41, 110));
    expect(list().scrollTop).toBe(300);

    // It's still known that there is nothing before them
    scrollTo(list(), 0);
    expect(fetchOlderMessages).toHaveBeenCalledOnce();
  });

  test('Are replaced after reconnecting when something can be missing in between', async () => {
    vi.mocked(fetchOlderMessages).mockResolvedValueOnce(range(41, 50));
    open(range(51, 100));
    await act(async () => scrollTo(list(), 0));
    inbox(range(201, 250));
    expect(numbers()).toEqual(numbersFrom(201, 250));
    // Instead of somewhere in between messages that weren't there before
    expect(list().scrollTop).toBe(list().scrollHeight);

    vi.mocked(fetchOlderMessages).mockResolvedValueOnce(range(151, 200));
    await act(async () => scrollTo(list(), 0));
    expect(fetchOlderMessages).toHaveBeenLastCalledWith('c2', 201);
    expect(numbers()).toEqual(numbersFrom(151, 250));
  });

  test('Only show the latest messages of an inbox that replaced another one', () => {
    open(range(1, 200));
    inbox(range(301, 350));
    expect(numbers()).toEqual(numbersFrom(301, 350));
    inbox(range(341, 345));
    expect(numbers()).toEqual(numbersFrom(341, 345));
    inbox(range(401, 600));
    expect(numbers()).toEqual(numbersFrom(551, 600));
  });

  test('Are ignored when the inbox was replaced meanwhile, and asked for again', async () => {
    open(range(101, 150));
    const outdated = defer();
    scrollTo(list(), 0);
    inbox(range(201, 250));
    scrollTo(list(), 0);
    // Only one at a time
    expect(fetchOlderMessages).toHaveBeenCalledOnce();

    const next = defer();
    await outdated.respond(range(51, 100));
    expect(numbers()).toEqual(numbersFrom(201, 250));
    expect(fetchOlderMessages).toHaveBeenLastCalledWith('c2', 201);
    await next.respond(range(151, 200));
    expect(numbers()).toEqual(numbersFrom(151, 250));
  });

  test('Offer to try again when it fails, instead of doing so while scrolling', async () => {
    open(range(101, 150));
    const { fail } = defer();
    scrollTo(list(), 0);
    const height = list().scrollHeight;
    await fail();
    expect(list().scrollTop).toBe(0);
    expect(list().scrollHeight).toBe(height);
    scrollTo(list(), 20);
    scrollTo(list(), 0);
    expect(fetchOlderMessages).toHaveBeenCalledOnce();

    const { respond } = defer();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(fetchOlderMessages).toHaveBeenCalledTimes(2);
    expect(list()).toHaveFocus();
    await respond(range(91, 100));
    expect(numbers()).toEqual(numbersFrom(91, 150));
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  test('Do not offer to try again when there turn out to be none meanwhile', async () => {
    open(range(101, 150));
    const { fail } = defer();
    scrollTo(list(), 0);
    inbox(range(148, 150));
    await fail();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  test('Only offer to try again for the messages before the ones that are there', async () => {
    const response = fc.constantFrom('fail' as const, 'respond' as const);
    // The same messages, some new ones, or ones that nothing is known before of
    const newer = fc.constantFrom(0, 20, 100);

    await fc.assert(
      fc.asyncProperty(response, newer, fc.boolean(), async (response, newer, reconnects) => {
        vi.mocked(fetchOlderMessages).mockReset().mockResolvedValue([]);
        open(range(101, 150));
        const older = defer();
        scrollTo(list(), 0);
        expect(fetchOlderMessages).toHaveBeenLastCalledWith('c2', 101);
        if (reconnects) inbox(range(101 + newer, 150 + newer));
        const isReplaced = reconnects && newer === 100;
        scrollTo(list(), 0);

        if (response === 'fail') await older.fail();
        else await older.respond(range(51, 100));
        expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(
          response === 'fail' && !isReplaced ? 1 : 0
        );
        // Nobody has to ask for those before the new ones
        if (isReplaced) expect(fetchOlderMessages).toHaveBeenLastCalledWith('c2', 201);
      }),
      { examples: [['fail', 100, true]] }
    );
  });

  test('Do not scroll down, and neither does a new message while reading them', async () => {
    const scroll = vi.fn();
    open(range(101, 150));
    const shown = list();
    // Not on all of them, because a frame of the last test can still be on its way
    shown.scrollTo = scroll;
    const { respond } = defer();
    scrollTo(list(), 100);
    await respond(range(51, 100));
    FakeSocket.latest.receive(Message.encode(range(151, 151)[0]).finish());
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(list()).toBe(shown);
    expect(scroll).not.toHaveBeenCalled();
    expect(list().scrollTop).toBe(100 + 50 * HEIGHT);
    expect(numbers()).toEqual(numbersFrom(51, 151));
  });

  test('What this tab had does not say that there are none before it', async () => {
    localStorage.setItem('userID', `${ME}`);
    saveInbox([{ ...conversation(2), messages: range(41, 100) }]);
    render(<Messages />, { wrapper: MemoryRouter });
    fireEvent.click(card(2));
    scrollTo(list(), 0);
    expect(numbers()).toEqual(numbersFrom(71, 100));
    expect(fetchOlderMessages).not.toHaveBeenCalled();

    inbox(range(61, 110));
    expect(numbers()).toEqual(numbersFrom(61, 110));
    await act(async () => scrollTo(list(), 0));
    expect(fetchOlderMessages).toHaveBeenCalledExactlyOnceWith('c2', 61);
  });

  test('A message that comes in twice is shown and counted once', () => {
    localStorage.setItem('userID', `${ME}`);
    render(<Messages />, { wrapper: MemoryRouter });
    inbox(range(1, 10), 1);
    const receive = (message: MessageProps) =>
      FakeSocket.latest.receive(Message.encode(message).finish());
    receive(range(10, 10)[0]);
    expect(card(2)).toHaveTextContent('1 unread');
    receive(range(11, 11)[0]);
    receive(range(11, 11)[0]);
    expect(card(2)).toHaveTextContent('2 unread');

    // These can be different ones
    receive({ ...range(12, 12)[0], id: 0 });
    receive({ ...range(12, 12)[0], id: 0 });
    expect(card(2)).toHaveTextContent('4 unread');
    fireEvent.click(card(2));
    expect(numbers()).toEqual([...numbersFrom(1, 12), 12]);
  });

  describe('and a message that was not confirmed', () => {
    const mine = (id: number): MessageProps => ({ ...message(2, true, 'hi', 1), id });
    const say = (times = 1) => {
      for (let i = 0; i < times; i++) {
        write('hi');
        pressEnter();
      }
    };
    const sent = () =>
      FakeSocket.latest.raw.filter((data) => {
        try {
          return Message.decode(data).content === 'hi';
        } catch {
          return false;
        }
      }).length;
    /** Sent without hearing about it, and then once more. The first one can have been saved. */
    const sayAgain = (times = 1) => {
      say(times);
      act(() => vi.advanceTimersByTime(10000));
      for (let i = 0; i < times; i++) pick('Send again');
    };
    /** Without a connection, so it's sent once there is one. */
    const sayOffline = (times?: number) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      act(() => FakeSocket.latest.onclose?.({ code: 1006 }));
      say(times);
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });
    const reconnect = () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      act(() => vi.advanceTimersByTime(1000));
      act(() => FakeSocket.latest.onopen?.());
    };

    test('is not sent again when an older one that says the same dropped out', () => {
      open([mine(1), ...range(2, 50)]);
      say();
      expect(sent()).toBe(1);
      act(() => vi.advanceTimersByTime(10000));
      pick('Send again');
      // Counting them would find one before and after
      inbox([...range(2, 50), mine(51)]);
      expect(sent()).toBe(1);
      expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
      expect(screen.queryByText(/Unable to send/)).not.toBeInTheDocument();
    });

    test('is sent exactly once when it was not saved', () => {
      open([mine(1), ...range(2, 50)]);
      sayOffline();
      reconnect();
      expect(sent()).toBe(0);
      inbox(range(2, 51));
      expect(sent()).toBe(1);
      inbox(range(2, 51));
      expect(sent()).toBe(1);
      expect(screen.getByText('Sending…')).toBeInTheDocument();
    });

    test('is only confirmed by one that is new', () => {
      open(range(1, 50));
      sayAgain(2);
      expect(sent()).toBe(2);
      inbox([...range(2, 50), mine(51)]);
      expect(sent()).toBe(3);
      expect(screen.getAllByText('Sending…')).toHaveLength(1);
    });

    test('is not confirmed by an old one that was not loaded', () => {
      open(range(51, 100));
      sayOffline();
      reconnect();
      // From a chat server that sends everything again
      inbox([mine(1), ...range(2, 100)]);
      expect(sent()).toBe(1);
      expect(screen.getByText('Sending…')).toBeInTheDocument();
    });

    test('is up to you when more was said than fits in the inbox', () => {
      open(range(1, 50));
      sayAgain();
      inbox(range(101, 150));
      expect(sent()).toBe(1);
      expect(unsent()).toHaveLength(1);

      pick('Send again');
      inbox(range(101, 150));
      expect(sent()).toBe(2);
    });

    test('is still counted while ids are unknown', () => {
      const unknown = (messages: MessageProps[]) => messages.map((m) => ({ ...m, id: 0 }));
      open(unknown([mine(1), ...range(2, 60)]));
      sayAgain(2);
      inbox([mine(1), ...range(2, 60), mine(61)]);
      expect(sent()).toBe(3);
      expect(screen.getAllByText('Sending…')).toHaveLength(1);
    });

    test('is not lost when hearing twice about another one that says the same', () => {
      open(range(1, 10));
      say(2);
      const saved = Message.encode(mine(11)).finish();
      // Before it renders
      act(() => {
        FakeSocket.latest.onmessage?.({ data: saved });
        FakeSocket.latest.onmessage?.({
          data: EventMessage.encode({
            event: EventType.CONVERSATIONS,
            respConvos: {
              conversations: [{ ...conversation(2), messages: [...range(1, 10), mine(11)] }],
            },
          }).finish(),
        });
        FakeSocket.latest.onmessage?.({ data: saved });
      });
      expect(screen.getAllByText('Sending…')).toHaveLength(1);
    });
  });
});

/** From one to the other, instead of a note to yourself. */
const from = (sender: number, content: string, day: number, read = false) => ({
  ...message(2, sender === ME, content, day),
  fromSelf: false,
  read,
});
const receiveMessage = (message: MessageProps) =>
  FakeSocket.latest.receive(Message.encode(message).finish());

describe('Messages only count as read', () => {
  const setHidden = (isHidden: boolean) => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(isHidden);
    fireEvent(document, new Event('visibilitychange'));
  };
  const isUnread = () => expect(card(2)).toHaveTextContent(/1 unread$/);
  afterEach(() => void vi.restoreAllMocks());

  test('while the tab is visible', () => {
    openInbox([2]);
    fireEvent.click(card(2));
    setHidden(true);
    const latest = from(2, 'anybody there?', 2);
    receiveMessage(latest);
    expect(markedAsRead()).toEqual([]);
    isUnread();

    setHidden(false);
    expect(markedAsRead()).toEqual([{ convid: 'c2', to: ME, from: 2, lastId: latest.id }]);
    confirmRead(2);
    expect(card(2)).not.toHaveTextContent('unread');
    // There is nothing new
    setHidden(true);
    setHidden(false);
    expect(markedAsRead()).toHaveLength(1);
  });

  test('while they are using this window', () => {
    openInbox([2]);
    fireEvent.click(card(2));
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    const latest = from(2, 'anybody there?', 2);
    receiveMessage(latest);
    expect(markedAsRead()).toEqual([]);
    isUnread();

    hasFocus.mockReturnValue(true);
    fireEvent(window, new Event('focus'));
    expect(markedAsRead()).toEqual([{ convid: 'c2', to: ME, from: 2, lastId: latest.id }]);
  });

  test('and the others are counted once, whether they come in before the server says so or after', async () => {
    await fc.assert(
      fc.property(fc.nat(3), fc.nat(3), fc.nat(3), (read, before, after) => {
        cleanup();
        openInbox([2, 3]);
        const all = Array.from({ length: read + before + after }, (_, i) =>
          message(2, false, `${i}`, i + 2)
        );
        for (const message of all.slice(0, read + before)) receiveMessage(message);
        // The server already has all of them
        const respRead = {
          ...{ convid: 'c2', to: ME, from: 2, read: true, unread: before + after },
          lastId: all[read - 1]?.id ?? conversation(2).messages[0].id,
        };
        receiveEvent({ event: EventType.MARK_AS_READ, respRead });
        for (const message of all.slice(read + before)) receiveMessage(message);
        const count = within(card(2)).queryByText('unread')?.previousSibling?.textContent ?? 0;
        expect(Number(count)).toBe(before + after);
      })
    );
  });

  test('without showing them as unread while the server catches up', () => {
    openInbox([2]);
    fireEvent.click(card(2));
    const messages = [2, 3].map((day) => message(2, false, 'hi', day));
    messages.forEach(receiveMessage);
    const respRead = { convid: 'c2', to: ME, from: 2, read: true, unread: 1 };
    receiveEvent({
      event: EventType.MARK_AS_READ,
      respRead: { ...respRead, lastId: messages[0].id },
    });
    expect(card(2)).not.toHaveTextContent('unread');
  });

  test('once somebody is done reading older ones', () => {
    openInbox([2, 3]);
    const messages = Array.from({ length: 40 }, (_, i) => message(2, false, `number ${i}.`, 1));
    receiveConversations([{ ...conversation(2), messages }, conversation(3)]);
    fireEvent.click(card(2));
    scrollTo(listOf(2), 900);
    receiveMessage(from(2, 'below', 2));
    fireEvent.click(card(2));
    expect(markedAsRead()).toEqual([]);
    isUnread();

    scrollTo(listOf(2), 41 * HEIGHT);
    expect(markedAsRead()).toHaveLength(1);

    // Another one doesn't open where this one was
    confirmRead(2);
    scrollTo(listOf(2), 900);
    fireEvent.click(card(3));
    const latest = message(3, false, 'hey', 2);
    receiveMessage(latest);
    expect(markedAsRead().slice(1)).toEqual([{ convid: 'c3', to: ME, from: 3, lastId: latest.id }]);
  });
});

describe('Without an open conversation', () => {
  test('the latest unread one is a click away', () => {
    openInbox([2, 3]);
    expect(screen.getByRole('heading', { name: 'Pick a conversation' })).toBeInTheDocument();
    receiveMessage(message(3, false, 'are you there', 2));
    expect(screen.getByRole('heading', { name: 'user3 wrote to you' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open chat' }));
    expect(screen.getByRole('heading', { name: 'user3' })).toBeInTheDocument();
  });

  test('the last one is a click away, with what was written there, but does not open itself on phones', () => {
    const first = render(<Messages />, { wrapper: MemoryRouter });
    receiveConversations([conversation(2), conversation(3)]);
    fireEvent.click(card(3));
    write('not done yet');
    first.unmount();

    render(<Messages />, { wrapper: MemoryRouter });
    receiveConversations([conversation(2), { ...conversation(3), unread: 1 }]);
    expect(markedAsRead()).toEqual([]);
    receiveConversations([conversation(2), conversation(3)]);
    expect(screen.getByRole('heading', { name: 'Pick up with user3' })).toBeInTheDocument();
    expect(screen.getByText('Your draft: not done yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue chat' }));
    expect(screen.getByRole('textbox')).toHaveValue('not done yet');
  });

  test('going back in the browser closes it first, and forward opens it again', async () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: 'home' },
        { path: '/messages', element: <Messages /> },
      ],
      { initialEntries: ['/', '/messages'] }
    );
    render(<RouterProvider router={router} />);
    receiveConversations([conversation(2), conversation(3)]);
    const isOpen = (name: string) => screen.findByRole('heading', { name });
    fireEvent.click(card(2));
    await isOpen('user2');
    await vi.waitFor(() => expect(router.state.location.state).toEqual({ conversation: 2 }));
    fireEvent.click(card(3));
    await isOpen('user3');
    await vi.waitFor(() => expect(router.state.location.state).toEqual({ conversation: 3 }));

    await act(() => router.navigate(-1));
    await isOpen('Pick up with user3');
    await act(() => router.navigate(1));
    await isOpen('user3');
    fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
    await vi.waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/messages');
    await act(() => router.navigate(-1));
    expect(screen.getByText('home')).toBeInTheDocument();
  });
});

describe('Next to the list, the recent conversation', () => {
  const isOpen = (user: number) => expect(box()).toHaveAccessibleName(`Message user${user}`);
  const isClosed = () => expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  const unread = (user: number) => ({ ...conversation(user), unread: 1 });
  const load = () => render(<Messages />, { wrapper: MemoryRouter });
  const original = window.matchMedia;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.setItem('userID', `${ME}`);
    window.matchMedia = (query) => ({
      ...original(query),
      matches: /min-width/.test(query) || original(query).matches,
    });
  });
  afterEach(() => {
    window.matchMedia = original;
    sessionStorage.clear();
  });

  test('opens by itself, without taking the focus', () => {
    load();
    receiveConversations([conversation(2), { ...conversation(3), messages: [from(3, 'hey', 5)] }]);
    isOpen(3);
    expect(document.body).toHaveFocus();
    expect(markedAsRead()).toEqual([]);

    fireEvent.click(card(2));
    isOpen(2);
    expect(box()).toHaveFocus();
  });

  test('is the one that was open before, with what was written there', () => {
    const first = load();
    receiveConversations([conversation(2), conversation(3)]);
    fireEvent.click(card(3));
    write('not done yet');
    first.unmount();

    load();
    // It can be out of date, and doesn't offer what is about to happen
    isClosed();
    expect(screen.queryByRole('button', { name: 'Continue chat' })).not.toBeInTheDocument();
    receiveConversations([conversation(2), conversation(3)]);
    isOpen(3);
    expect(box()).toHaveValue('not done yet');
  });

  test('stays closed while something is unread, so that nobody is told that you saw it', () => {
    saveInbox([conversation(2), conversation(3)]);
    load();
    receiveConversations([unread(2), conversation(3)]);
    isClosed();
    expect(markedAsRead()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Open chat' }));
    isOpen(2);
    expect(markedAsRead()).toHaveLength(1);
  });

  test('does not replace one that was opened first, or a username that is being written', () => {
    saveInbox([conversation(2), conversation(3)]);
    const first = load();
    fireEvent.click(card(3));
    receiveConversations([conversation(2), conversation(3)]);
    isOpen(3);
    first.unmount();

    load();
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
    receiveConversations([conversation(2), conversation(3)]);
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /^Message / })).not.toBeInTheDocument();
  });

  test('is not in the way of going back, and stays when following the link again', async () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: 'home' },
        { path: '/messages', element: <Messages /> },
      ],
      // Like after reloading with another one open
      { initialEntries: ['/', { pathname: '/messages', state: { conversation: 2 } }] }
    );
    render(<RouterProvider router={router} />);
    await vi.waitFor(() => expect(router.state.location.state).toBeNull());
    receiveConversations([conversation(2), conversation(3)]);
    isOpen(2);
    fireEvent.click(card(3));
    isOpen(3);
    await act(() => router.navigate('/messages', { replace: true }));
    isOpen(3);
    await act(() => router.navigate(-1));
    expect(screen.getByText('home')).toBeInTheDocument();
  });
});

describe('Seen', () => {
  const open = (messages: MessageProps[]) => {
    openInbox([2]);
    receiveConversations([{ ...conversation(2), messages }]);
    fireEvent.click(card(2));
  };
  /** The messages that say so. */
  const seen = () =>
    within(screen.getByRole('list', { name: /^Conversation with/ }))
      .queryAllByText(/Seen$/)
      .map((label) => label.closest('li')!.querySelector('p:has(.sr-only)')!.lastChild);
  const see = ({ id }: MessageProps) =>
    receiveEvent({ event: EventType.SEEN, seen: { convid: 'c2', by: 2, lastId: id } });

  test('is only below the latest one that they have seen', () => {
    const mine = ['first', 'second', 'third'].map((text) => from(ME, text, 2));
    open([from(2, 'theirs', 1), ...mine]);
    expect(seen()).toEqual([]);

    see(mine[1]);
    expect(seen()).toMatchObject([{ textContent: 'second' }]);
    see(mine[2]);
    expect(seen()).toMatchObject([{ textContent: 'third' }]);
    // Late, and about what is known already
    see(mine[0]);
    expect(seen()).toMatchObject([{ textContent: 'third' }]);

    receiveMessage(from(ME, 'fourth', 3));
    expect(seen()).toMatchObject([{ textContent: 'third' }]);
    receiveMessage(from(2, 'an answer', 4));
    expect(seen()).toEqual([]);
  });

  test('is on the card too, until they answer', () => {
    const mine = from(ME, 'mine', 2);
    open([from(2, 'theirs', 1, true), mine]);
    expect(card(2)).not.toHaveTextContent('Seen');
    see(mine);
    expect(card(2)).toHaveTextContent(/You: mine Seen$/);
    receiveMessage(from(2, 'an answer', 3));
    expect(card(2)).toHaveTextContent(/an answer$/);
  });

  test('can be turned off here, and then asks the chat server what still shows', async () => {
    vi.mocked(fetchUserSettings).mockResolvedValue({ showSeen: true });
    vi.mocked(setShowSeen).mockResolvedValueOnce({ success: true });
    open([from(ME, 'mine', 1, true)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Read receipts on' }));

    const asked = () =>
      FakeSocket.latest.sent.filter(({ event }) => event === EventType.CONVERSATIONS).length;
    const before = asked();
    fireEvent.click(screen.getByRole('switch', { name: 'Read receipts' }));
    expect(setShowSeen).toHaveBeenCalledWith(false);
    await vi.waitFor(() => expect(asked()).toBe(before + 1));
    // Stays open, to see what it did
    expect(screen.getByRole('switch', { name: 'Read receipts' })).not.toBeChecked();

    // Already before the chat server answers, which leaves out older messages
    expect(seen()).toEqual([]);
    expect(card(2)).not.toHaveTextContent('Seen');
  });

  test('is also there for what was seen before', () => {
    open([from(ME, 'old', 1, true), from(ME, 'new', 2)]);
    expect(seen()).toMatchObject([{ textContent: 'old' }]);
  });

  test('is never about messages from them, or notes to yourself', () => {
    open([from(2, 'theirs', 1, true)]);
    expect(seen()).toEqual([]);
    receiveConversations([
      { ...conversation(ME), messages: [{ ...message(ME, true, 'note', 1), read: true }] },
    ]);
    fireEvent.click(card(ME));
    expect(seen()).toEqual([]);
  });
});

describe('Typing', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  const isShown = () => {
    const label = screen.queryByText('user2 is typing');
    const inList = !!label && !label.closest('[aria-hidden=true]');
    expect(!!screen.queryByText('Typing…')).toBe(inList);
    return inList;
  };
  const theyType = (typing: boolean) =>
    receiveEvent({ event: EventType.TYPING, typing: { convid: 'c2', to: ME, from: 2, typing } });
  /** What they were told since the last time. */
  const told = () =>
    FakeSocket.latest.sent
      .splice(0)
      .filter(({ event }) => event === EventType.TYPING)
      .map(({ typing }) => [typing!.to, typing!.convid, typing!.typing]);

  test('shows until they stop, send it, or are gone', () => {
    openInbox([2, 3]);
    fireEvent.click(card(2));
    expect(isShown()).toBe(false);
    theyType(true);
    expect(isShown()).toBe(true);
    theyType(false);
    expect(isShown()).toBe(false);

    theyType(true);
    receiveMessage(from(2, 'there', 2));
    expect(isShown()).toBe(false);

    theyType(true);
    wait(4000);
    theyType(true);
    wait(4000);
    expect(isShown()).toBe(true);
    wait(2000);
    expect(isShown()).toBe(false);
  });

  test('is told once in a while, and when you stop', () => {
    openInbox([2, 3]);
    fireEvent.click(card(2));
    write('h');
    write('he');
    wait(2900);
    write('hel');
    expect(told()).toEqual([[2, 'c2', true]]);
    wait(200);
    write('hell');
    expect(told()).toEqual([[2, 'c2', true]]);
    write('');
    expect(told()).toEqual([[2, 'c2', false]]);
    write(' ');
    expect(told()).toEqual([]);

    // The message says enough
    write('hi');
    pressEnter();
    expect(told()).toEqual([[2, 'c2', true]]);
    write('and');
    expect(told()).toEqual([[2, 'c2', true]]);

    fireEvent.click(card(3));
    expect(told()).toEqual([[2, 'c2', false]]);
    write('hey');
    expect(told()).toEqual([[3, 'c3', true]]);
  });

  test('is not told about notes to yourself', () => {
    openInbox([ME]);
    fireEvent.click(card(ME));
    write('milk');
    expect(told()).toEqual([]);
  });
});
