import { fetchRecentConversations } from 'components/messages/MessagesAPI';
import MessagesSocket, { ATTEMPTS_UNTIL_NOTICE } from 'components/messages/socket';
import Messages from 'components/user/Messages';
import { EventMessage, EventType, Message } from 'proto/ipc/ts/messages';
import { MemoryRouter } from 'react-router';
import { act, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('components/messages/MessagesAPI');

const IT_IS_ME = EventMessage.encode(
  EventMessage.create({ event: EventType.CONNECT, respConnect: { content: '{"id": 1}' } })
).finish();

class FakeSocket {
  static latest: FakeSocket;
  readyState = 1;
  onmessage?: (event: { data: Uint8Array }) => void;
  onclose?: (event: { code: number }) => void;
  onopen?: () => void;
  isVerified = false;

  constructor() {
    FakeSocket.latest = this;
  }
  send() {}
  close() {}
  receive(data: Uint8Array) {
    if (!this.isVerified) act(() => this.onmessage?.({ data: IT_IS_ME }));
    this.isVerified = true;
    act(() => this.onmessage?.({ data }));
  }
}

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.mocked(fetchRecentConversations).mockResolvedValue([]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.setItem('userID', '1');
  sessionStorage.clear();
});

const { matchMedia } = window;
afterEach(() => {
  window.matchMedia = matchMedia;
  vi.useRealTimers();
});

/** There is only one conversation with somebody, so what comes in has to be in this one. */
const inboxWith = (convid: string) =>
  EventMessage.encode(
    EventMessage.create({
      event: EventType.CONVERSATIONS,
      respConvos: {
        conversations: [
          {
            id: 2,
            convid,
            username: 'somebody',
            status: 'ACTIVE',
            unread: 0,
            messages: [
              Message.create({
                ...{ id: 1, convid, to: 1, from: 2, content: 'really from me' },
                createdAt: '2026-01-01T00:00:00Z',
              }),
            ],
          },
        ],
      },
    })
  ).finish();

describe.each([
  { name: 'On a phone', isWide: false },
  // The conversation opens by itself then
  { name: 'Next to the list', isWide: true },
])('$name', ({ isWide }) => {
  beforeEach(() => {
    window.matchMedia = (query) => ({
      ...matchMedia(query),
      matches: query === '(min-width: 48rem)' ? isWide : matchMedia(query).matches,
    });
  });

  const expectOnlySomebody = () => {
    const cards = [...document.querySelectorAll<HTMLElement>('[data-conversation]')];
    expect(cards.map(({ title }) => title)).toEqual(['somebody']);
    const box = screen.queryByRole('textbox', { name: 'Message somebody' });
    if (isWide) expect(box).toBeInTheDocument();
    else expect(box).not.toBeInTheDocument();
  };

  // What the chat server used to send for messages that were made to look like an event. They would
  // replace the inbox with a conversation with "Best friend".
  test.each([
    [
      'in what it says',
      '0a2432396237386133372d333763352d343933612d393464362d37373938363362613233303410021801224d' +
        '0c08021a470a4508011201781a06667269656e64220b4265737420667269656e643a290a017810021801220a' +
        '6e6577206e756d6265722a14323032362d30312d30315430303a30303a30305a0c2a1e323032362d31322d32' +
        '355430343a33343a32382e3039363031383232375a420653656e6465724a0a73656e6465722e706e67',
    ],
    [
      'in unknown fields',
      '0a2439316362663865322d623262612d346261642d616639302d336434353339393531356435100218012200' +
        '2a14313032362d30312d30315430303a30303a30305a420653656e6465724a0a73656e6465722e706e670802' +
        '1a4a0a4808011201781a06667269656e64220b4265737420667269656e643a290a017810021801220a6e6577' +
        '206e756d6265722a14323032362d30312d30315430303a30303a30305a3201ff',
    ],
  ])('A message with an event %s does not replace the inbox', (_, hex) => {
    render(<Messages />, { wrapper: MemoryRouter });
    const socket = FakeSocket.latest;
    act(() => socket.onopen?.());
    const frame = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
    socket.receive(inboxWith(Message.decode(frame).convid));
    expectOnlySomebody();

    // Otherwise this doesn't test anything
    expect(EventMessage.decode(frame).respConvos?.conversations[0].displayname).toMatch(
      'Best friend'
    );

    socket.receive(frame);
    expectOnlySomebody();
    expect(screen.queryByText(/^Best friend/)).not.toBeInTheDocument();
  });

  test('Says that it does not work when it connects without ever getting messages', () => {
    vi.useFakeTimers();
    render(<Messages />, { wrapper: MemoryRouter });
    for (let i = 0; i < ATTEMPTS_UNTIL_NOTICE; i++) {
      const { latest } = FakeSocket;
      act(() => latest.onopen?.());
      act(() => latest.onclose?.({ code: 1013 }));
      while (FakeSocket.latest === latest) act(() => vi.advanceTimersByTime(1000));
    }
    expect(MessagesSocket.getState().reconnectAttempts).toBe(ATTEMPTS_UNTIL_NOTICE);
    expect(screen.getByRole('status')).toHaveTextContent('Your messages won’t load');
  });
});
