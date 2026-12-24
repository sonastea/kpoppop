import Messages, { type MessageProps } from 'components/user/Messages';
import * as fc from 'fast-check';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { shortDate } from 'utils/format';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { UserCardProps } from '../UserCard';

const ME = 1;

class FakeSocket {
  static latest: FakeSocket;
  sent: EventMessage[] = [];
  raw: Uint8Array[] = [];
  readyState = 1;
  onmessage?: (event: { data: Uint8Array }) => void;
  onclose?: (event: { code: number }) => void;
  onopen?: () => void;

  constructor() {
    FakeSocket.latest = this;
  }
  send(data: Uint8Array) {
    this.raw.push(data);
    try {
      this.sent.push(EventMessage.decode(data));
    } catch {
      // A chat message, those are sent as is
    }
  }
  close() {}
  receive(data: Uint8Array) {
    act(() => this.onmessage?.({ data }));
  }
}

const message = (user: number, fromSelf: boolean, content: string, day: number) =>
  ({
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

const card = (user: number) =>
  screen
    .getAllByRole('listitem')
    .find((item) => item.querySelector('span')?.textContent === `user${user}`)!;

const markedAsRead = () =>
  FakeSocket.latest.sent
    .filter(({ event }) => event === EventType.MARK_AS_READ)
    .map(({ reqRead }) => reqRead);

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
  Element.prototype.scrollIntoView = () => {};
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
        render(<Messages />);
        const respConvos = { conversations: users.map(conversation) };
        FakeSocket.latest.receive(
          EventMessage.encode({ event: EventType.CONVERSATIONS, respConvos }).finish()
        );
        if (openUser) fireEvent.click(card(openUser));
        const read = { convid: `c${openUser}`, to: ME, from: openUser };
        const expectedRead = openUser ? [read] : [];
        expect(markedAsRead()).toEqual(expectedRead);

        const unread = new Map(users.map((user) => [user, 0]));
        for (const [index, { user, fromSelf }] of messages.entries()) {
          const latest = message(user, fromSelf, `message ${index}`, index + 2);
          FakeSocket.latest.receive(Message.encode(latest).finish());

          if (!fromSelf && user === openUser) expectedRead.push(read);
          expect(markedAsRead()).toEqual(expectedRead);

          if (fromSelf) unread.set(user, 0);
          else if (user !== openUser) unread.set(user, unread.get(user)! + 1);
          const date = shortDate(latest.createdAt);
          const count = unread.get(user) ? `${unread.get(user)} unread` : '';
          expect(card(user)).toHaveTextContent(`user${user}${date}${latest.content}${count}`);
        }
      }
    )
  );
});

/** Opens the inbox with these conversations. */
const openInbox = (users: number[]) => {
  localStorage.setItem('userID', `${ME}`);
  render(<Messages />);
  receiveConversations(users.map(conversation));
};
const receiveConversations = (conversations: UserCardProps[]) =>
  FakeSocket.latest.receive(
    EventMessage.encode({ event: EventType.CONVERSATIONS, respConvos: { conversations } }).finish()
  );
const box = () => screen.getByRole('textbox', { name: 'Message' });
const write = (text: string) => fireEvent.change(box(), { target: { value: text } });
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

describe('A message that the server did not confirm', () => {
  const now = () => new Date().toISOString();
  const saved = { ...message(2, true, 'hi', 1), createdAt: now() };
  const history = conversation(2).messages;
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

  test('is only sent again when it was not saved', () => {
    act(() => vi.advanceTimersByTime(10000));
    const before = FakeSocket.latest.raw.length;
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    expect(box()).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(chats(before)).toHaveLength(0);

    receiveConversations([{ ...conversation(2), messages: [...history, saved] }]);
    expect(chats(before)).toHaveLength(1);
    expect(screen.getAllByText('Sending…')).toHaveLength(1);
  });
});
