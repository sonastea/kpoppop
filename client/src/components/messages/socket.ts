import { MESSAGES_WS_URL } from 'Global.d';
import { ContentMarkAsRead, ContentTyping, EventMessage, EventType } from 'proto/ipc/ts/messages';
import { create } from 'zustand';

type MessagesSocketType = {
  reconnectAttempts: number;
  reconnecting: boolean;
  /** Once it works. */
  resetAttempts: () => void;
  ws: WebSocket | null;
  connect: () => void;
  close: () => void;
  reconnect: () => void;
  /** Without waiting for the next attempt. */
  reconnectNow: () => void;
};

const INITIAL_RECONNECT_INTERVAL = 1000; // 1 second in milliseconds
const MAX_RECONNECT_INTERVAL = 30000; // 30 seconds in milliseconds
const MAX_RECONNECT_ATTEMPTS = 10;
/** How long it can take until there is an inbox. Some connections open and then never do anything. */
const CONNECT_TIMEOUT = 20000;
/** How many times it can fail before saying so. */
export const ATTEMPTS_UNTIL_NOTICE = 3;

let timer: ReturnType<typeof setTimeout> | undefined;
let deadline: ReturnType<typeof setTimeout> | undefined;

const disconnect = (ws: WebSocket | null) => {
  clearTimeout(timer);
  clearTimeout(deadline);
  if (!ws) return;
  // One that never connected fails when it's closed, which isn't a reason to connect again
  ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
  ws.close(1000);
};

const MessagesSocket = create<MessagesSocketType>((set, get) => ({
  reconnectAttempts: 0,
  reconnecting: false,
  ws: null,

  connect: () => {
    const ws = new WebSocket(MESSAGES_WS_URL);
    ws.binaryType = 'arraybuffer';
    set({ ws });
    clearTimeout(deadline);
    deadline = setTimeout(() => get().reconnect(), CONNECT_TIMEOUT);
  },

  close: () => {
    disconnect(get().ws);
    set({ ws: null, reconnecting: false, reconnectAttempts: 0 });
  },

  reconnect: () => {
    const { ws, reconnectAttempts, reconnecting, connect } = get();

    if (reconnecting) return;

    disconnect(ws);
    set({ ws: null });

    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      set({ reconnecting: true });

      const expInterval = Math.min(
        INITIAL_RECONNECT_INTERVAL * Math.pow(2, reconnectAttempts),
        MAX_RECONNECT_INTERVAL
      );

      timer = setTimeout(() => {
        const attempt = reconnectAttempts + 1;
        console.log(
          `Reconnection attempt ${attempt}/${MAX_RECONNECT_ATTEMPTS}, waiting ${expInterval}ms`
        );

        set({ reconnectAttempts: attempt });
        connect();
        set({ reconnecting: false });
      }, expInterval);
    } else {
      console.error('Max reconnect attempts reached.');
      set({ reconnecting: false });
    }
  },

  reconnectNow: () => {
    const { ws, connect } = get();
    disconnect(ws);
    // Some attempts, so that it still counts as not working until it does
    set({ reconnecting: false, reconnectAttempts: ATTEMPTS_UNTIL_NOTICE });
    connect();
  },

  resetAttempts: () => {
    clearTimeout(deadline);
    set({ reconnectAttempts: 0, reconnecting: false });
  },
}));

const send = (ws: WebSocket, event: Partial<EventMessage>) => {
  const encoded = EventMessage.encode(EventMessage.create(event)).finish();
  ws.send(encoded as Uint8Array<ArrayBuffer>);
};

export const sendEvent = (ws: WebSocket, event: EventType, reqRead?: ContentMarkAsRead) =>
  send(ws, { event, reqRead });

export const sendTyping = (ws: WebSocket, typing: ContentTyping) =>
  send(ws, { event: EventType.TYPING, typing });

export default MessagesSocket;
