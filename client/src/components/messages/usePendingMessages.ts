import type { MessageProps } from 'components/user/Messages';
import { useEffect, useRef, useState } from 'react';
import { INBOX_SIZE, hasUnknownIds } from './history';
import { getSavedConversations, getUnsent, saveUnsent } from './savedConversations';
import type { UserCardProps } from './UserCard';

export type Pending = {
  id: number;
  /** What the server knows it by, which only saves one with this id. */
  clientId: string;
  /** The user it's for. */
  to: number;
  convid: string;
  content: string;
  /** When it showed up, on the clock of `performance.now()`. */
  sentAt: number;
  /**
   * `checking` is before sending it again, because it can have been saved the first time. Also what
   * it is without a connection, `reconcile` sends it once there is one.
   */
  status: 'sending' | 'checking' | 'failed';
  /** Whether the server can have it. Without that, one that says the same is about another one. */
  isSent: boolean;
  /** Which answer of the server the inbox has to come after, before sending it again. */
  checkAfter?: number;
  /** Somebody sends it again after it failed, which should say so right away. */
  isRetry?: boolean;
  /** It's from before the page was loaded again, and the inbox hasn't been there since. */
  isRestored?: boolean;
};

/** Whether it always says below it how it's going, and not only when it's the last one. */
export const hasOwnStatus = ({ status, isRetry }: Pending) => status === 'failed' || !!isRetry;

/** How long the server can take to respond, in milliseconds. */
const TIMEOUT = 10000;

const messagesWith = (conversations: UserCardProps[], user: number) =>
  conversations.find(({ id }) => id === user)?.messages ?? [];

/**
 * Whether a message can be this one, going by what it says. Only for a server or a device that
 * doesn't know about `clientId` yet, others are never mistaken for each other.
 */
const isSame = (message: MessageProps, { to, content }: Pending) =>
  !message.clientId && message.to === to && message.content === content;

/**
 * What is new in a conversation. The chat server can leave out older messages, so `after` doesn't
 * have to have everything that is in `before`.
 */
const compare = (before: MessageProps[], after: MessageProps[], heard: Set<number>) => {
  // Without ids there is only how often something was said
  if (hasUnknownIds(before) || hasUnknownIds(after)) {
    const confirmed = new Map<string, number>();
    return {
      hasGap: false,
      confirm: (pending: Pending) => {
        const count = (messages: MessageProps[]) =>
          messages.filter((message) => isSame(message, pending)).length;
        const earlier = confirmed.get(pending.content) ?? 0;
        if (count(after) - count(before) <= earlier) return undefined;
        confirmed.set(pending.content, earlier + 1);
        return 0;
      },
    };
  }

  const known = new Set(before.map(({ id }) => id));
  // `after` can also go back further than `before`, and those aren't new
  const oldest = before[0]?.id ?? 0;
  const added = after.filter(({ id }) => id > oldest && !known.has(id));
  // One that already came in by itself was about another one of yours
  const unheard = added.filter(({ id }) => !heard.has(id));
  return {
    /** Whether more was said than fits, so that some of it can be in neither one. */
    hasGap: after.length >= INBOX_SIZE && added[0]?.id === after[0].id,
    /**
     * The id of what a message was saved as, which is 0 when that isn't known. Each new one is only
     * about one of them.
     */
    confirm: (pending: Pending) => {
      const index = unheard.findIndex((message) => isSame(message, pending));
      return index < 0 ? undefined : unheard.splice(index, 1)[0].id;
    },
  };
};

/**
 * What wasn't confirmed before the page was loaded again. It's never sent again by itself: that can
 * be days later, or in a copy of the tab.
 */
const restore = (userId?: number): Pending[] =>
  getUnsent(userId).map((message, id) => ({
    ...message,
    id,
    clientId: message.clientId ?? crypto.randomUUID(),
    sentAt: performance.now(),
    // Not known for one from before this was saved with it
    isSent: message.isSent ?? true,
    status: message.status === 'failed' ? 'failed' : 'sending',
    isRestored: true,
  }));

type Connection = {
  /** Your own id. */
  userId?: number;
  /** Sends it, and returns whether there was a connection for it. */
  transmit: (message: Pending) => boolean;
  /**
   * Asks for the conversations, which should end up in `reconcile`. Returns which answer they come
   * after, if there is a connection.
   */
  refresh: () => number | undefined;
};

/**
 * Your messages from when you send them until the server has them. They have a `clientId` until then,
 * so that it's safe to send one again that could have been saved.
 */
const usePendingMessages = ({ userId, transmit, refresh }: Connection) => {
  const [pending, setPending] = useState(() => restore(userId));
  // Not only state, because responses can come in faster than it renders
  const latest = useRef(pending);
  /** What was on the screen when the restored ones were. */
  const [saved] = useState(() => (pending.length ? getSavedConversations(userId) : undefined));
  /** Yours that came in by themselves. Each was about one message, and isn't about another. */
  const heard = useRef(new Set<number>());
  /** What the ones that were confirmed are saved as, or 0 when that isn't known. */
  const savedAs = useRef(new Map<number, number>());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const nextId = useRef(pending.length);

  const update = (messages: Pending[]) => {
    latest.current = messages;
    setPending(messages);
    // Right away, somebody can reload the page just after sending it
    if (userId) saveUnsent(userId, messages);
  };

  const startTimer = (id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      setTimeout(() => setStatus(id, 'failed'), TIMEOUT)
    );
  };

  useEffect(() => {
    for (const { id, status } of latest.current) if (status !== 'failed') startTimer(id);
    return () => timers.current.forEach(clearTimeout);
  }, []);

  const setStatus = (id: number, status: Pending['status']) => {
    update(latest.current.map((other) => (other.id === id ? { ...other, status } : other)));
    if (status === 'failed') clearTimeout(timers.current.get(id));
    else startTimer(id);
  };

  const remove = (message: Pending) => {
    clearTimeout(timers.current.get(message.id));
    update(latest.current.filter(({ id }) => id !== message.id));
  };

  const deliver = (message: Pending) => {
    if (!transmit(message)) return;
    update(
      latest.current.map((other) => (other.id === message.id ? { ...other, isSent: true } : other))
    );
    setStatus(message.id, 'sending');
  };

  const send = (message: Pick<Pending, 'to' | 'convid' | 'content'>, isConnected: boolean) => {
    const id = nextId.current++;
    const added: Pending = {
      ...message,
      ...{ id, status: 'checking', sentAt: performance.now(), isSent: false },
      clientId: crypto.randomUUID(),
    };
    update([...latest.current, added]);
    startTimer(id);
    if (isConnected) deliver(added);
  };

  const retry = (id: number) => {
    // An inbox that is on its way can be from before it was saved
    const checkAfter = refresh();
    update(
      latest.current.map((other) =>
        other.id === id ? { ...other, isRetry: true, checkAfter } : other
      )
    );
    setStatus(id, 'checking');
  };

  const discard = (id: number) => {
    const message = latest.current.find((other) => other.id === id);
    if (message) remove(message);
  };

  /** One of your messages came back. */
  const confirm = (message: MessageProps) => {
    const { id, clientId } = message;
    if (id) heard.current.add(id);
    const sent = latest.current.find((other) =>
      clientId ? other.clientId === clientId : other.isSent && isSame(message, other)
    );
    if (!sent) return;
    savedAs.current.set(sent.id, id);
    remove(sent);
  };

  /**
   * Some can have been saved without hearing about it, which are the ones that are new. `answers` is
   * how many answers came before these conversations.
   */
  const reconcile = (before: UserCardProps[], after: UserCardProps[], answers: number) => {
    const changes = new Map<string, ReturnType<typeof compare>>();
    const all = latest.current;
    // From now on, `before` has what was there
    if (all.some(({ isRestored }) => isRestored))
      update(all.map((message) => ({ ...message, isRestored: false })));
    for (const message of all) {
      const { to, isRestored } = message;
      const key = `${to}-${!!isRestored}`;
      // Without what was on the screen, nobody knows which ones are new
      const known = isRestored ? (saved ?? after) : before;
      const now = messagesWith(after, to);
      const change = changes.get(key) ?? compare(messagesWith(known, to), now, heard.current);
      changes.set(key, change);
      const exact = now.find(({ clientId }) => clientId && clientId === message.clientId);
      const savedId = exact?.id ?? (message.isSent ? change.confirm(message) : undefined);
      if (savedId !== undefined) {
        savedAs.current.set(message.id, savedId);
        remove(message);
      } else if (message.isSent && change.hasGap) {
        // It can have been saved in between. Sending it again could say it twice, so that is up to
        // whoever wrote it.
        setStatus(message.id, 'failed');
      } else if (message.status === 'checking' && answers >= (message.checkAfter ?? 0)) {
        // The conversation can have been started since then, on another device or by them
        const convid = after.find(({ id }) => id === message.to)?.convid ?? message.convid;
        deliver({ ...message, convid });
      }
    }
  };

  return { pending, savedAs: savedAs.current, send, retry, discard, confirm, reconcile };
};

export default usePendingMessages;
