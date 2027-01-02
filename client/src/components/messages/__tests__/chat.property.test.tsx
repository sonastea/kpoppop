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
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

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

  between(a: number, b: number) {
    return this.conversations.find(({ members }) => `${members}` === `${[a, b].sort()}`);
  }

  save(from: number, to: number, content: string, convid = '') {
    // Neither popsocket nor the database takes these, and nobody hears about it
    if (/[\0\b]/.test(content)) return;
    let conversation = this.between(from, to);
    if (convid && conversation?.convid !== convid) return;
    if (!conversation) {
      conversation = { convid: `c${from}-${to}`, members: [from, to].sort(), messages: [] };
      this.conversations.push(conversation);
    }
    const id = this.conversations.reduce((sum, { messages }) => sum + messages.length, 1);
    const fromSelf = from === to;
    const message = {
      ...{ id, convid: conversation.convid, from, to, content, fromSelf, read: false },
      createdAt: new Date(Date.UTC(2024, 0, 1, 0, id)).toISOString(),
    };
    conversation.messages.push(message);
    const { displayname, username, photo } = person(from);
    // It's the same for both of them
    const sender = fromSelf ? {} : { fromUser: displayname ?? username, fromPhoto: photo };
    this.tell(Message.encode({ ...message, ...sender }).finish());
  }

  /** Somebody opens the conversation with the other one. */
  read(reader: number, writer: number) {
    const conversation = this.between(reader, writer);
    const unread = conversation?.messages.filter((m) => m.from === writer && !m.read) ?? [];
    if (!conversation || !unread.length || reader === writer) return;
    for (const message of unread) message.read = true;
    const seen = { convid: conversation.convid, by: reader, lastId: unread.slice(-1)[0].id };
    if (writer === this.userId)
      this.tell(EventMessage.encode(EventMessage.create({ event: EventType.SEEN, seen })).finish());
  }

  tell(data: Uint8Array) {
    if (Socket.latest.readyState === 1) Socket.latest.toClient.push(data);
  }

  inbox(): UserCardProps[] {
    return this.conversations
      .filter(({ members }) => members.includes(this.userId))
      .map(({ convid, members, messages }) => ({
        ...person(members.find((id) => id !== this.userId) ?? this.userId),
        ...{ convid, messages, status: 'ACTIVE' },
        unread: messages.filter((m) => m.to === this.userId && !m.fromSelf && !m.read).length,
      }));
  }

  /** Handles what this tab sent. */
  handle() {
    for (const data of Socket.latest.toServer.splice(0)) {
      if (data[0] !== 8) {
        const { to, content, convid } = Message.decode(data);
        this.save(this.userId, to, content!, convid);
        continue;
      }
      const { event, reqRead } = EventMessage.decode(data);
      const reply = (content: Partial<EventMessage>) =>
        this.tell(EventMessage.encode(EventMessage.create({ event, ...content })).finish());
      if (event === EventType.CONNECT)
        reply({ respConnect: { content: `{"id": ${this.userId}}` } });
      if (event === EventType.CONVERSATIONS) reply({ respConvos: { conversations: this.inbox() } });
      if (event === EventType.MARK_AS_READ && reqRead) {
        const { convid, to, from } = reqRead;
        this.read(to, from);
        reply({ respRead: { convid, to, from, unread: 0, read: true } });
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

const start = () => {
  server = new ChatServer();
  Socket.all = [];
  localStorage.setItem('userID', `${ME}`);
  render(<Messages />, {
    wrapper: MemoryRouter,
    Context: { user: { ...person(ME), role: 'USER' } },
  });
  server.save(2, ME, 'hello', '');
  settle();
};

beforeEach(() => {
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Somebody tries again for as long as something wasn't sent. */
const sendAll = () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    act(() => vi.advanceTimersByTime(10_000));
    const buttons = screen.queryAllByRole('button', { name: 'Unable to send' });
    if (!buttons.length) return;
    for (const button of buttons) {
      fireEvent.click(button);
      fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    }
    settle();
  }
};

const who = fc.constantFrom(ME, 2, 3, 4);
const action = fc.oneof(
  fc.record({ type: fc.constant('open' as const), id: who }),
  fc.record({ type: fc.constant('write' as const) }),
  // To you, or from another device of yours
  fc.record({ type: fc.constant('elsewhere' as const), id: who, isMine: fc.boolean() }),
  fc.record({ type: fc.constant('they read' as const), id: who }),
  fc.record({
    type: fc.constantFrom('handle' as const, 'respond' as const, 'settle' as const),
  }),
  fc.record({
    type: fc.constant('disconnect' as const),
    code: fc.constantFrom(1000, 1001, 1006, 1008, 1013),
  })
);

test('Shows what the chat server has, and sends everything once, whatever happens in between', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(action, { minLength: 1, maxLength: 12 }), async (actions) => {
      start();
      const written = new Map<number, string[]>();
      let current: number | undefined;
      for (const [index, action] of actions.entries()) {
        const text = `message ${index}`;
        if (action.type === 'open') await open((current = action.id));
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
      }
      settle();
      expectSameAsServer();

      for (const [id, texts] of written) {
        await open(id);
        sendAll();
        const saved = server.between(ME, id)!.messages.map(({ content }) => content);
        expect(saved.filter((content) => texts.includes(content!)).sort()).toEqual(texts.sort());
        expectConversationWith(id);
        expectSameAsServer();
      }
    }),
    { numRuns: 60 }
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
    fc.asyncProperty(who, fc.array(fc.constantFrom(2, 3, 4)), async (userId, recipients) => {
      reload.mockClear();
      start();
      disconnect();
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
