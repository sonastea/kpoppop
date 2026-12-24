import Messages, { type MessageProps } from 'components/user/Messages';
import * as fc from 'fast-check';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { shortDate } from 'utils/format';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { beforeEach, expect, test, vi } from 'vitest';
import type { UserCardProps } from '../UserCard';

const ME = 1;

class FakeSocket {
  static latest: FakeSocket;
  sent: EventMessage[] = [];
  onmessage?: (event: { data: Uint8Array }) => void;

  constructor() {
    FakeSocket.latest = this;
  }
  send(data: Uint8Array) {
    this.sent.push(EventMessage.decode(data));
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
          expect(card(user)).toHaveTextContent(
            `user${user}${date}${latest.content}${unread.get(user) || ''}`
          );
        }
      }
    )
  );
});
