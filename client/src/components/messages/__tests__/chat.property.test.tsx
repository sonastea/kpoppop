import * as fc from 'fast-check';
import {
  fetchOlderMessages,
  fetchRecentConversations,
  findUserIfExists,
} from 'components/messages/MessagesAPI';
import Messages, { type MessageProps } from 'components/user/Messages';
import { fetchUserSettings } from 'components/user/UserAPI';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { MemoryRouter } from 'react-router';
import { act, fireEvent, render, screen, within } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { UserCardProps } from '../UserCard';

vi.mock('components/messages/MessagesAPI');
vi.mock('components/user/UserAPI');

const ME = 1;

type Person = { id: number; username: string; displayname?: string; photo?: string };

const PEOPLE: Person[] = [
  { id: ME, username: 'mockUser', displayname: 'It’s me', photo: 'https://example.com/me.png' },
  { id: 2, username: 'asami' },
  { id: 3, username: 'bolin', displayname: 'Bo' },
  // Anybody can call themselves like the username of somebody else
  { id: 4, username: 'mako', displayname: 'bolin' },
];
const person = (id: number) => PEOPLE.find((person) => person.id === id)!;

/** The socket of this tab. What is on its way in either direction is lost when it closes. */
class Socket {
  static latest: Socket;
  static all: Socket[] = [];
  readyState = 1;
  toServer: Uint8Array[] = [];
  toClient: Uint8Array[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: Uint8Array }) => void;
  onclose?: (event: { code: number }) => void;

  constructor() {
    Socket.latest = this;
    Socket.all.push(this);
  }
  send(data: Uint8Array) {
    this.toServer.push(data);
  }
  close() {
    this.readyState = 3;
  }
}

/** Does what popsocket does, for one tab. Others write from somewhere else. */
class ChatServer {
  conversations: { convid: string; members: number[]; messages: MessageProps[] }[] = [];
  /** Who the session belongs to. */
  userId = ME;
  /** How many messages of each conversation are in the inbox. */
  fits = Infinity;
  /** Whether it's a version that does. */
  knowsClientIds = true;
  /** What it says about who the session belongs to. */
  identity?: string;
  /** Whether the inbox comes before it says who the session belongs to. */
  pushesFirst = false;

  between(a: number, b: number) {
    return this.conversations.find(({ members }) => `${members}` === `${[a, b].sort()}`);
  }

  /** Without a `clientId` it's from a device that doesn't have the latest version yet. */
  save(from: number, to: number, content: string, convid = '', clientId?: string) {
    // Neither popsocket nor the database takes these, and nobody hears about it
    if (/[\0\b]/.test(content)) return;
    if (!this.knowsClientIds) clientId = undefined;
    const earlier =
      clientId &&
      this.conversations
        .flatMap(({ messages }) => messages)
        .find((message) => message.from === from && message.clientId === clientId);
    if (earlier) {
      this.tell(Message.encode(earlier).finish());
      return;
    }
    let conversation = this.between(from, to);
    if (convid && conversation?.convid !== convid) return;
    if (!conversation) {
      conversation = { convid: `c${from}-${to}`, members: [from, to].sort(), messages: [] };
      this.conversations.push(conversation);
    }
    const id = this.conversations.reduce((sum, { messages }) => sum + messages.length, 1);
    const fromSelf = from === to;
    const message = {
      ...{ id, convid: conversation.convid, from, to, content, fromSelf, read: false, clientId },
      createdAt: new Date(Date.UTC(2024, 0, 1, 0, id)).toISOString(),
    };
    conversation.messages.push(message);
    const { displayname, username, photo } = person(from);
    // It's the same for both of them
    const sender = fromSelf ? {} : { fromUser: displayname ?? username, fromPhoto: photo };
    this.tell(Message.encode({ ...message, ...sender }).finish());
  }

  /** Somebody opens the conversation with the other one. */
  read(reader: number, writer: number, upTo = Infinity) {
    const conversation = this.between(reader, writer);
    const unread =
      conversation?.messages.filter((m) => m.from === writer && !m.read && m.id <= upTo) ?? [];
    if (!conversation || !unread.length || reader === writer) return;
    for (const message of unread) message.read = true;
    const seen = { convid: conversation.convid, by: reader, lastId: unread.slice(-1)[0].id };
    if (writer === this.userId)
      this.tell(EventMessage.encode(EventMessage.create({ event: EventType.SEEN, seen })).finish());
  }

  /** Popsocket also sends the inbox when nobody asked, after it had trouble with the others. */
  pushInbox() {
    const respConvos = { conversations: this.inbox() };
    const event = EventMessage.create({ event: EventType.CONVERSATIONS, respConvos });
    this.tell(EventMessage.encode(event).finish());
  }

  tell(data: Uint8Array) {
    if (Socket.latest.readyState === 1) Socket.latest.toClient.push(data);
  }

  inbox(): UserCardProps[] {
    return this.conversations
      .filter(({ members }) => members.includes(this.userId))
      .map(({ convid, members, messages }) => ({
        ...person(members.find((id) => id !== this.userId) ?? this.userId),
        ...{ convid, status: 'ACTIVE' },
        messages: messages
          .slice(-this.fits)
          .map((m) => (m.from === this.userId ? m : { ...m, clientId: undefined })),
        unread: messages.filter((m) => m.to === this.userId && !m.fromSelf && !m.read).length,
      }));
  }

  /** Handles what this tab sent. */
  handle() {
    for (const data of Socket.latest.toServer.splice(0)) {
      if (data[0] !== 8) {
        const { to, content, convid, clientId } = Message.decode(data);
        this.save(this.userId, to, content!, convid, clientId);
        continue;
      }
      const { event, reqRead } = EventMessage.decode(data);
      const reply = (content: Partial<EventMessage>) =>
        this.tell(EventMessage.encode(EventMessage.create({ event, ...content })).finish());
      if (event === EventType.CONNECT)
        reply({ respConnect: { content: this.identity ?? `{"id": ${this.userId}}` } });
      if (event === EventType.CONVERSATIONS) reply({ respConvos: { conversations: this.inbox() } });
      if (event === EventType.MARK_AS_READ && reqRead) {
        const { convid, to, from, lastId } = reqRead;
        this.read(to, from, lastId || undefined);
        const unread = this.inbox().find((inbox) => inbox.convid === convid)?.unread ?? 0;
        reply({ respRead: { convid, to, from, unread, read: true, lastId } });
      }
    }
  }
}

let server: ChatServer;
const reload = vi.fn();

const respond = () => {
  for (const data of Socket.latest.toClient.splice(0))
    act(() => Socket.latest.onmessage?.({ data }));
};
const disconnect = (code = 1006) => {
  const socket = Socket.latest;
  if (socket.readyState !== 1) return;
  socket.readyState = 3;
  act(() => socket.onclose?.({ code }));
};
/** Until nothing is on its way anymore. */
const settle = () => {
  for (let second = 0; second < 60 && Socket.latest.readyState !== 1; second++)
    act(() => vi.advanceTimersByTime(1000));
  expect(Socket.latest.readyState).toBe(1);
  if (!opened.has(Socket.latest)) {
    opened.add(Socket.latest);
    if (server.pushesFirst) server.pushInbox();
    act(() => Socket.latest.onopen?.());
  }
  while (Socket.latest.toServer.length || Socket.latest.toClient.length) {
    server.handle();
    respond();
  }
};
const opened = new WeakSet<Socket>();

const cards = () => [...document.querySelectorAll<HTMLElement>('[data-conversation]')];
const open = async (id: number) => {
  const card = cards().find(({ dataset }) => dataset.conversation === `${id}`);
  if (card) fireEvent.click(card);
  else {
    const { username } = person(id);
    vi.mocked(findUserIfExists).mockResolvedValue({ ...person(id), status: 'ACTIVE' });
    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: username } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    // Until the field is gone, it doesn't come back with fake timers otherwise
    await act(async () => vi.advanceTimersByTime(300));
  }
};
const box = () => screen.queryByRole('textbox', { name: /^Message / });
/** Who the conversation on the screen is with, which can also have opened by itself. */
const openWith = () => {
  const profile = screen.queryByRole('heading', { level: 2 })?.closest('a')?.getAttribute('href');
  return PEOPLE.find(({ username }) => profile === `/user/${username}`)?.id;
};
const write = (text: string) => {
  fireEvent.change(box()!, { target: { value: text } });
  fireEvent.keyDown(box()!, { code: 'Enter' });
};

const conversationList = () => screen.queryByRole('list', { name: /^Conversation with / });
/** What the open conversation shows, without who said it. */
const bubbles = () =>
  [...(conversationList()?.querySelectorAll('p:has(> .sr-only:first-child)') ?? [])].map(
    (bubble) => bubble.lastChild!.textContent
  );

/** Everything on the screen is what the chat server would say about it. */
const expectSameAsServer = () => {
  const inbox = server
    .inbox()
    .sort((a, b) => b.messages.slice(-1)[0].id - a.messages.slice(-1)[0].id);
  expect(
    cards().map((card) => {
      const item = card.closest('li')!;
      return {
        id: Number(card.dataset.conversation),
        username: card.title,
        name: card.textContent,
        photo: item.querySelector('img')?.getAttribute('src') ?? undefined,
        says: item.querySelector('.truncate.whitespace-pre')?.textContent,
        isSeen: !!item.querySelector('[title=Seen]'),
        unread: Number(within(item).queryByText('unread')?.previousSibling?.textContent ?? 0),
      };
    })
  ).toEqual(
    inbox.map(({ id, username, displayname, photo, messages, unread }) => {
      const { from, content, read: isSeen } = messages.slice(-1)[0];
      const isMine = from !== id;
      const says = `${isMine ? 'You: ' : ''}${content}`;
      const img = photo && expect.stringContaining('example.com');
      const name = displayname ?? username;
      return { id, username, name, photo: img, says, isSeen: isMine && isSeen, unread };
    })
  );
};

const expectConversationWith = (id: number) => {
  const { username, displayname } = person(id);
  const title = screen.getByRole('heading', { level: 2 });
  expect(title).toHaveTextContent(displayname ?? username);
  expect(title.closest('a')).toHaveAttribute('href', `/user/${username}`);
  const messages = server.between(ME, id)?.messages ?? [];
  expect(bubbles()).toEqual(messages.map(({ content }) => content));
};

let page: ReturnType<typeof render>;
const load = () => {
  page = render(<Messages />, {
    wrapper: MemoryRouter,
    Context: { user: { ...person(ME), role: 'USER' } },
  });
};
/** Loses what is on its way, and what isn't saved in this tab. */
const reloadPage = () => {
  fireEvent(window, new Event('pagehide'));
  page.unmount();
  load();
};
/** How much fits next to each other, and whether there is nothing unread at the start. */
let layout: { isWide: boolean; isAllRead: boolean };
const start = () => {
  server = new ChatServer();
  Socket.all = [];
  // What wasn't sent in the run before this one isn't about this one
  sessionStorage.clear();
  localStorage.setItem('userID', `${ME}`);
  load();
  server.save(2, ME, 'hello', '');
  if (layout.isAllRead) server.read(ME, 2);
  settle();
  // By itself
  expect(openWith()).toBe(layout.isWide && layout.isAllRead ? 2 : undefined);
};

const { matchMedia } = window;
beforeEach(() => {
  window.matchMedia = (query) => ({
    ...matchMedia(query),
    matches: query === '(min-width: 48rem)' ? layout.isWide : matchMedia(query).matches,
  });
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  Element.prototype.scrollTo = () => {};
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.mocked(fetchRecentConversations).mockReset().mockResolvedValue({ statusCode: 403 });
  vi.mocked(fetchOlderMessages).mockReset().mockResolvedValue([]);
  vi.stubGlobal('location', { ...window.location, reload });
  reload.mockClear();
  vi.mocked(fetchUserSettings).mockReset().mockResolvedValue({});
});
afterEach(() => {
  window.matchMedia = matchMedia;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const sendAgain = () => {
  for (const button of screen.queryAllByRole('button', { name: 'Unable to send' })) {
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
  }
};
/** With the button for the connection. */
const tryAgain = () => {
  const button = screen.queryByRole('button', { name: 'Try again' });
  if (button) fireEvent.click(button);
};

/** Somebody tries again for as long as something wasn't sent. */
const sendAll = () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    act(() => vi.advanceTimersByTime(10_000));
    if (!screen.queryAllByRole('button', { name: 'Unable to send' }).length) return;
    sendAgain();
    settle();
  }
};

const who = fc.constantFrom(ME, 2, 3, 4);
const action = fc.oneof(
  fc.record({ type: fc.constant('open' as const), id: who }),
  // People also say the same thing twice
  fc.record({ type: fc.constant('write' as const), isSame: fc.boolean() }),
  // To you, or from another device of yours
  fc.record({ type: fc.constant('elsewhere' as const), id: who, isMine: fc.boolean() }),
  fc.record({ type: fc.constant('they read' as const), id: who }),
  fc.record({
    type: fc.constantFrom('handle' as const, 'respond' as const, 'settle' as const),
  }),
  fc.record({
    type: fc.constant('disconnect' as const),
    code: fc.constantFrom(1000, 1001, 1006, 1008, 1013),
  }),
  fc.record({ type: fc.constant('wait' as const), seconds: fc.constantFrom(1, 3, 10, 30) }),
  fc.record({
    type: fc.constantFrom(
      'push' as const,
      'reload' as const,
      'send again' as const,
      'try again' as const
    ),
  })
);

describe.each([
  { name: 'On a phone', isWide: false, isAllRead: false },
  { name: 'Next to the list', isWide: true, isAllRead: false },
  // Then the recent conversation opens by itself
  { name: 'Next to the list, with nothing unread', isWide: true, isAllRead: true },
])('$name', ({ isWide, isAllRead }) => {
  beforeEach(() => {
    layout = { isWide, isAllRead };
  });

  test('Shows what the chat server has, and sends everything once, whatever happens in between', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(action, { minLength: 1, maxLength: 12 }), async (actions) => {
        start();
        const written = new Map<number, string[]>();
        for (const [index, action] of actions.entries()) {
          const current = openWith();
          const text = action.type === 'write' && action.isSame ? 'again' : `message ${index}`;
          if (action.type === 'open') await open(action.id);
          else if (action.type === 'write' && current) {
            write(text);
            written.set(current, [...(written.get(current) ?? []), text]);
          } else if (action.type === 'elsewhere') {
            const [from, to] = action.isMine ? [ME, action.id] : [action.id, ME];
            server.save(from, to, text);
          } else if (action.type === 'they read') server.read(action.id, ME);
          else if (action.type === 'handle') server.handle();
          else if (action.type === 'respond') respond();
          else if (action.type === 'settle') settle();
          else if (action.type === 'disconnect') disconnect(action.code);
          else if (action.type === 'wait') act(() => vi.advanceTimersByTime(action.seconds * 1000));
          else if (action.type === 'push') server.pushInbox();
          else if (action.type === 'send again') sendAgain();
          else if (action.type === 'try again') tryAgain();
          else if (action.type === 'reload') reloadPage();
        }
        tryAgain();
        settle();
        // All of them before looking at any, as the list also says what wasn't sent to others
        for (const id of written.keys()) {
          await open(id);
          sendAll();
        }
        expectSameAsServer();

        for (const [id, texts] of written) {
          await open(id);
          const saved = server.between(ME, id)!.messages.map(({ content }) => content);
          expect(saved.filter((content) => texts.includes(content!)).sort()).toEqual(texts.sort());
          expectConversationWith(id);
          expectSameAsServer();
        }
      }),
      { numRuns: 60 }
    );
  });

  /** What the server has of what you wrote to somebody. */
  const savedFor = (id: number) => server.between(ME, id)?.messages.map(({ content }) => content);

  test('The same text that was saved only counts for one of them', async () => {
    start();
    await open(3);
    write('again');
    disconnect();
    write('again');
    // So that it isn't on the screen when it's saved, and the inbox has it as a new one
    await open(2);
    settle();
    await open(3);
    sendAll();
    expect(savedFor(3)).toEqual(['again', 'again']);
  });

  test('What was written without a connection is sent, whatever was said on another device', async () => {
    const text = fc.constantFrom('same', 'other');
    await fc.assert(
      fc.asyncProperty(
        fc.array(text, { minLength: 1, maxLength: 3 }),
        fc.array(text, { maxLength: 3 }),
        async (here, onPhone) => {
          start();
          await open(2);
          disconnect();
          for (const content of here) write(content);
          for (const content of onPhone) server.save(ME, 2, content);
          settle();
          expect(savedFor(2)).toEqual(['hello', ...onPhone, ...here]);
          expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
        }
      )
    );
  });

  /** It was saved, but the connection is gone before this tab hears about it. */
  const writeUnheard = (text: string) => {
    write(text);
    server.handle();
    disconnect();
  };

  test('Each one that was sent is saved once, whatever other devices say and however often it’s tried', async () => {
    const step = fc.constantFrom(
      ...(['write', 'unheard', 'phone', 'reload', 'come back', 'again', 'lost', 'settle'] as const)
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
        start();
        await open(3);
        let fromHere = 0;
        let onPhone = 0;
        for (const step of steps) {
          if (openWith() !== 3) await open(3);
          if (step === 'write') write('same');
          else if (step === 'unheard') writeUnheard('same');
          else if (step === 'phone') server.save(ME, 3, 'same', '', `phone-${onPhone++}`);
          else if (step === 'reload') reloadPage();
          else if (step === 'come back') {
            const isSaved = !!savedFor(3);
            reloadPage();
            settle();
            // The one from before, with what wasn't sent
            if (isWide && isAllRead) expect(openWith()).toBe(isSaved ? 3 : 2);
          } else if (step === 'again') {
            act(() => vi.advanceTimersByTime(10_000));
            sendAgain();
          } else if (step === 'lost') disconnect();
          else settle();
          if (step === 'write' || step === 'unheard') fromHere++;
        }
        tryAgain();
        settle();
        if (openWith() !== 3) await open(3);
        sendAll();
        expect(savedFor(3)?.length ?? 0).toBe(fromHere + onPhone);
        if (fromHere + onPhone) expectConversationWith(3);
        expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
      }),
      { numRuns: 100 }
    );
  });

  test('Sending it again is safe after more was said than fits in the inbox', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 40, max: 70 }), fc.boolean(), async (more, isSaved) => {
        start();
        server.fits = 50;
        await open(2);
        if (isSaved) writeUnheard('only once');
        else {
          write('only once');
          disconnect();
        }
        for (let i = 0; i < more; i++) server.save(2, ME, `reply ${i}`);
        settle();
        sendAll();
        const saved = server.between(ME, 2)!.messages;
        expect(saved.filter(({ content }) => content === 'only once')).toHaveLength(1);
        expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Unable to send' })).not.toBeInTheDocument();
        // Where it belongs, which can be before what is loaded
        const shown = bubbles();
        const order = saved.map(({ content }) => content);
        expect(shown).toEqual(order.slice(-shown.length));
      })
    );
  });

  test('A server from before this still works as it did', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { maxLength: 4 }), async (areHeard) => {
        start();
        server.knowsClientIds = false;
        await open(2);
        for (const isHeard of areHeard) {
          if (isHeard) write('same');
          else writeUnheard('same');
          settle();
        }
        sendAll();
        expect(savedFor(2)).toEqual(['hello', ...areHeard.map(() => 'same')]);
        expectConversationWith(2);
      })
    );
  });

  test('Only what was on the screen is marked as read', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 3 }), fc.nat(3), async (seen, later) => {
        start();
        const isFocused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
        for (let i = 0; i < seen; i++) server.save(2, ME, `seen ${i}`);
        settle();
        await open(2);
        isFocused.mockReturnValue(true);
        act(() => void fireEvent.focus(window));
        // These are saved before it hears what was read, and come in when they look away
        isFocused.mockReturnValue(false);
        for (let i = 0; i < later; i++) server.save(2, ME, `later ${i}`);
        settle();
        const messages = server.between(ME, 2)!.messages;
        expect(messages.map(({ read }) => read)).toEqual(
          messages.map((_, index) => index < 1 + seen)
        );
        expectSameAsServer();
        isFocused.mockRestore();
      })
    );
  });

  test('What comes in is only read once somebody looks, also when it opened by itself', async () => {
    const step = fc.constantFrom(
      ...(['comes in', 'is saved', 'hide', 'leave', 'look', 'glance', 'lost', 'settle'] as const)
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
        start();
        if (!openWith()) await open(2);
        settle();
        const isFocused = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
        const isHidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
        const isLooking = () => document.hasFocus() && !document.hidden;
        const messages = () => server.between(ME, 2)!.messages;
        const read = () => messages().flatMap(({ read, content }) => (read ? [content] : []));
        const seen = new Set(bubbles());
        const look = () => {
          isFocused.mockReturnValue(true);
          isHidden.mockReturnValue(false);
          fireEvent(document, new Event('visibilitychange'));
          fireEvent.focus(window);
        };
        for (const [index, step] of steps.entries()) {
          if (step === 'comes in' || step === 'is saved') server.save(2, ME, `message ${index}`);
          if (step === 'comes in') respond();
          else if (step === 'hide') {
            isHidden.mockReturnValue(true);
            fireEvent(document, new Event('visibilitychange'));
          } else if (step === 'leave') isFocused.mockReturnValue(false);
          else if (step === 'look' || step === 'glance') {
            look();
            if (step === 'glance') isFocused.mockReturnValue(false);
          } else if (step === 'lost') disconnect();
          else if (step === 'settle') settle();
          if (isLooking() || step === 'glance') for (const text of bubbles()) seen.add(text);
          expect([...seen]).toEqual(expect.arrayContaining(read()));
        }
        settle();
        if (isLooking()) for (const text of bubbles()) seen.add(text);
        expect([...seen]).toEqual(expect.arrayContaining(read()));
        expectSameAsServer();
        look();
        settle();
        expect(read()).toEqual(messages().map(({ content }) => content));
        expectSameAsServer();
      }),
      // Another one is already saved while they look at the first
      { examples: [[['leave', 'comes in', 'is saved', 'glance']]] }
    );
  });

  test('Sending it again waits for an inbox from after that, and not one that was on its way', async () => {
    await fc.assert(
      fc.asyncProperty(fc.nat(3), fc.nat(2), async (before, after) => {
        start();
        await open(2);
        for (let i = 0; i < before; i++) server.pushInbox();
        write('only once');
        // It was saved, but everything that says so is late
        server.handle();
        act(() => vi.advanceTimersByTime(10_000));
        sendAgain();
        for (let i = 0; i < after; i++) server.pushInbox();
        settle();
        expect(savedFor(2)).toEqual(['hello', 'only once']);
        expectConversationWith(2);
      })
    );
  });

  test('A connection that doesn’t say whose it is, is replaced without sending anything', async () => {
    const answer = fc.constantFrom(undefined, '', '{}', '{"id": 0}', 'null');
    await fc.assert(
      fc.asyncProperty(answer, fc.boolean(), async (identity, pushesFirst) => {
        start();
        await open(2);
        disconnect();
        write('hi');
        act(() => vi.advanceTimersByTime(1000));
        const stuck = Socket.latest;
        // Without an answer at all it's only connected
        if (identity !== undefined) {
          Object.assign(server, { identity, pushesFirst });
          settle();
        }
        expect(savedFor(2)).toEqual(['hello']);
        Object.assign(server, { identity: undefined, pushesFirst: false });
        act(() => vi.advanceTimersByTime(30_000));
        expect(Socket.latest).not.toBe(stuck);
        expect(stuck.readyState).toBe(3);
        settle();
        sendAll();
        expect(savedFor(2)).toEqual(['hello', 'hi']);
        // And the one that works stays
        const works = Socket.latest;
        act(() => vi.advanceTimersByTime(120_000));
        expect(Socket.latest).toBe(works);
        expect(works.readyState).toBe(1);
      })
    );
  });

  test('The note that was sending is the one that moves, when another device says the same', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    await fc.assert(
      fc.asyncProperty(fc.nat(2), fc.nat(2), fc.boolean(), async (before, after, isHeard) => {
        start();
        await open(ME);
        write('first');
        settle();
        for (let i = 0; i < before; i++) server.save(ME, ME, 'same');
        respond();
        write('same');
        server.handle();
        // Otherwise it's only in the next inbox
        if (isHeard) respond();
        else disconnect();
        for (let i = 0; i < after; i++) server.save(ME, ME, 'same');
        settle();

        const moved = animate.mock.contexts.filter((element) => document.contains(element as Node));
        const shown = [...conversationList()!.querySelectorAll('p:has(> .sr-only:first-child)')];
        expect(shown).toHaveLength(1 + before + 1 + after);
        expect(
          shown.flatMap((text, i) => (moved.some((m) => (m as Node).contains(text)) ? [i] : []))
        ).toEqual([0, 1 + before]);
      })
    );
  });

  test('Sending it again also connects again', async () => {
    await fc.assert(
      fc.asyncProperty(fc.nat(12), async (failures) => {
        start();
        await open(2);
        disconnect();
        write('hi');
        for (let i = 0; i < failures; i++) {
          act(() => vi.advanceTimersByTime(30_000));
          disconnect();
        }
        act(() => vi.advanceTimersByTime(10_000));
        // It can have been time for another attempt by now
        if (Socket.latest.readyState === 1) disconnect();
        const connections = Socket.all.length;
        sendAgain();
        if (!screen.queryByText('Sending…')) return;
        expect(Socket.all).toHaveLength(connections + 1);
        settle();
        expect(savedFor(2)).toEqual(['hello', 'hi']);
      })
    );
  });

  test('Every conversation has the name of who it is with, whoever starts it from wherever', async () => {
    const others = fc.constantFrom(ME, 3, 4);
    const from = fc.constantFrom('them', 'here', 'my phone');
    const opens = fc.constantFrom('nothing', 'the same one', 'another one');
    await fc.assert(
      fc.asyncProperty(others, from, opens, async (id, from, opens) => {
        start();
        if (from === 'here') {
          await open(id);
          write('hi');
        } else server.save(from === 'them' ? id : ME, from === 'them' ? ME : id, 'hi');
        if (from === 'here') server.handle();
        respond();
        // Already before the inbox comes in again
        for (const card of cards())
          if (card.dataset.conversation !== `${ME}`)
            expect(card).not.toHaveTextContent(person(ME).displayname!);
        const next = { nothing: undefined, 'the same one': id, 'another one': 2 }[opens];
        if (next) await open(next);
        settle();
        expectSameAsServer();
        // Also when it was open before the inbox came in
        if (next) expectConversationWith(next);
        // Screen readers hear who wrote to you, and nothing about your own
        const says = screen.getAllByRole('status').map(({ textContent }) => textContent);
        const { username, displayname = username } = person(id);
        const isTheirs = from === 'them' && id !== ME;
        expect(says.filter((text) => text?.includes('hi'))).toEqual(
          isTheirs ? [`${displayname}: hi`] : []
        );
        await open(id);
        settle();
        expectConversationWith(id);
      })
    );
  });

  test('Nobody gets the conversation of somebody else by using their username as a name', async () => {
    start();
    server.save(4, ME, 'I am bolin');
    // Also before the inbox has who they really are
    respond();
    await open(3);
    expect(bubbles()).toEqual([]);
    settle();
    expectConversationWith(3);
    write('a secret for bolin');
    settle();
    expect(server.between(ME, 4)!.messages).toHaveLength(1);
    expect(server.between(ME, 3)!.messages).toHaveLength(1);
  });

  test('Everything that can be written is sent once, without what the chat server does not take', async () => {
    const unusual = fc.constantFrom(
      '\0',
      '\b',
      '\uD83D',
      '\uDE00',
      '\uFEFF',
      '\u200B',
      '💜',
      '\n',
      '한'
    );
    const text = fc.array(
      fc.oneof(unusual, fc.string({ maxLength: 3 }), fc.string({ unit: 'binary', maxLength: 3 })),
      {
        minLength: 1,
        maxLength: 6,
      }
    );
    await fc.assert(
      fc.asyncProperty(text, async (parts) => {
        start();
        await open(2);
        const text = parts.join('');
        fireEvent.change(box()!, { target: { value: text } });
        const typed = (box() as HTMLTextAreaElement).value;
        fireEvent.keyDown(box()!, { code: 'Enter' });
        settle();
        sendAll();

        const expected = [...typed]
          .filter((character) => character !== '\0' && character !== '\b')
          .map((character) => (/^[\uD800-\uDFFF]$/.test(character) ? '\uFFFD' : character))
          .join('');
        const sent = server.between(ME, 2)!.messages.slice(1);
        expect(sent.map(({ content }) => content)).toEqual(expected.trim() ? [expected] : []);
        expect(screen.queryByText('Sending…')).not.toBeInTheDocument();
        expect(screen.queryByText(/Unable to send/)).not.toBeInTheDocument();
      }),
      { examples: [[['a', '\0']], [['\b']], [['half an emoji \uD83D']]] }
    );
  });

  test.each([1000, 1001, 1005, 1006, 1008, 1011, 1013, 4000])(
    'Connects again when the chat closes the connection with %i',
    (code) => {
      start();
      server.save(2, ME, 'while you were gone');
      disconnect(code);
      settle();
      expect(Socket.all).toHaveLength(2);
      expectSameAsServer();
    }
  );

  test('Nothing is sent as somebody else who logged in in another tab', async () => {
    await fc.assert(
      fc.asyncProperty(who, fc.array(fc.constantFrom(2, 3, 4)), fc.boolean(), async (...input) => {
        const [userId, recipients, pushesFirst] = input;
        reload.mockClear();
        start();
        disconnect();
        server.pushesFirst = pushesFirst;
        for (const [index, id] of recipients.entries()) {
          await open(id);
          write(`secret ${index}`);
        }
        localStorage.setItem('userID', `${userId}`);
        server.userId = userId;
        sessionStorage.setItem('current-user', '{}');
        settle();

        const secrets = server.conversations
          .flatMap(({ messages }) => messages)
          .filter(({ content }) => content?.startsWith('secret'));
        expect(secrets.every(({ from }) => from === ME)).toBe(true);
        expect(secrets).toHaveLength(userId === ME ? recipients.length : 0);
        expect(reload).toHaveBeenCalledTimes(userId === ME ? 0 : 1);
        // The next page doesn't start as the one before
        expect(sessionStorage.getItem('current-user')).toBe(userId === ME ? '{}' : null);
      })
    );
  });
});
