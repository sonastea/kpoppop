import type { MessageProps } from 'components/user/Messages';
import { useEffect, useRef, useState } from 'react';
import { INBOX_SIZE, hasUnknownIds } from './history';
import { getSavedConversations, getUnsent, saveUnsent } from './savedConversations';
import type { UserCardProps } from './UserCard';

export type Pending = {
  id: number;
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
  /** It's from before the page was loaded again, and the inbox hasn't been there since. */
  isRestored?: boolean;
};

/** How long the server can take to respond, in milliseconds. */
const TIMEOUT = 10000;

const messagesWith = (conversations: UserCardProps[], user: number) =>
  conversations.find(({ id }) => id === user)?.messages ?? [];

const isSame = (message: MessageProps, { to, content }: Pending) =>
  message.to === to && message.content === content;

/**
 * What is new in a conversation. The chat server can leave out older messages, so `after` doesn't
 * have to have everything that is in `before`.
 */
const compare = (before: MessageProps[], after: MessageProps[]) => {
  // Without ids there is only how often something was said
  if (hasUnknownIds(before) || hasUnknownIds(after)) {
    const confirmed = new Map<string, number>();
    return {
      hasGap: false,
      confirm: (pending: Pending) => {
        const count = (messages: MessageProps[]) =>
          messages.filter((message) => isSame(message, pending)).length;
        const earlier = confirmed.get(pending.content) ?? 0;
        const isSaved = count(after) - count(before) > earlier;
        if (isSaved) confirmed.set(pending.content, earlier + 1);
        return isSaved;
      },
    };
  }

  const known = new Set(before.map(({ id }) => id));
  // `after` can also go back further than `before`, and those aren't new
  const oldest = before[0]?.id ?? 0;
  const added = after.filter(({ id }) => id > oldest && !known.has(id));
  return {
    /** Whether more was said than fits, so that some of it can be in neither one. */
    hasGap: after.length >= INBOX_SIZE && added[0]?.id === after[0].id,
    /** Whether a message was saved. Each new one only says so once. */
    confirm: (pending: Pending) => {
      const index = added.findIndex((message) => isSame(message, pending));
      if (index >= 0) added.splice(index, 1);
      return index >= 0;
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
    sentAt: performance.now(),
    status: message.status === 'failed' ? 'failed' : 'sending',
    isRestored: true,
  }));

type Connection = {
  /** Your own id. */
  userId?: number;
  /** Sends it, if there is a connection. */
  transmit: (message: Pending) => void;
  /** Asks for the conversations, which should end up in `reconcile`. */
  refresh: () => void;
};

/**
 * Your messages from when you send them until the server has them. Messages don't have an id
 * before then, so this goes by what they say and which ones are new.
 */
const usePendingMessages = ({ userId, transmit, refresh }: Connection) => {
  const [pending, setPending] = useState(() => restore(userId));
  // Not only state, because responses can come in faster than it renders
  const latest = useRef(pending);
  /** What was on the screen when the restored ones were. */
  const [saved] = useState(() => (pending.length ? getSavedConversations(userId) : undefined));
  /** Yours that came in since then, which aren't about the restored ones anymore. */
  const heard = useRef(new Set<number>());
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

  const send = (message: Pick<Pending, 'to' | 'convid' | 'content'>, isConnected: boolean) => {
    const status = isConnected ? 'sending' : 'checking';
    const id = nextId.current++;
    const added: Pending = { ...message, id, status, sentAt: performance.now() };
    update([...latest.current, added]);
    setStatus(added.id, status);
    if (isConnected) transmit(added);
  };

  const retry = (id: number) => {
    setStatus(id, 'checking');
    refresh();
  };

  const discard = (id: number) => {
    const message = latest.current.find((other) => other.id === id);
    if (message) remove(message);
  };

  /** One of your messages came back. */
  const confirm = ({ id, to, content }: MessageProps) => {
    if (id) heard.current.add(id);
    const sent = latest.current.find((other) => other.to === to && other.content === content);
    if (sent) remove(sent);
  };

  /** Some can have been saved without hearing about it, which are the ones that are new. */
  const reconcile = (before: UserCardProps[], after: UserCardProps[]) => {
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
      const fresh = isRestored ? now.filter(({ id }) => !heard.current.has(id)) : now;
      const change = changes.get(key) ?? compare(messagesWith(known, to), fresh);
      changes.set(key, change);
      if (change.confirm(message)) {
        remove(message);
      } else if (change.hasGap) {
        // It can have been saved in between. Sending it again could say it twice, so that is up to
        // whoever wrote it.
        setStatus(message.id, 'failed');
      } else if (message.status === 'checking') {
        setStatus(message.id, 'sending');
        // The conversation can have been started since then, on another device or by them
        const convid = after.find(({ id }) => id === message.to)?.convid ?? message.convid;
        transmit({ ...message, convid });
      }
    }
  };

  return { pending, send, retry, discard, confirm, reconcile };
};

export default usePendingMessages;
