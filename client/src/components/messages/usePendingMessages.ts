import type { MessageProps } from 'components/user/Messages';
import { useEffect, useRef, useState } from 'react';
import type { UserCardProps } from './UserCard';

export type Pending = {
  id: number;
  /** The user it's for. */
  to: number;
  convid: string;
  content: string;
  /**
   * `checking` is before sending it again, because it can have been saved the first time. Also what
   * it is without a connection, `reconcile` sends it once there is one.
   */
  status: 'sending' | 'checking' | 'failed';
};

/** How long the server can take to respond, in milliseconds. */
const TIMEOUT = 10000;

/** How often something was said to somebody. */
const count = (conversations: UserCardProps[], { to, content }: Pending) =>
  conversations
    .find(({ id }) => id === to)
    ?.messages.filter((message) => message.to === to && message.content === content).length ?? 0;

type Connection = {
  /** Sends it, if there is a connection. */
  transmit: (message: Pending) => void;
  /** Asks for the conversations, which should end up in `reconcile`. */
  refresh: () => void;
};

/**
 * Your messages from when you send them until the server has them. Messages don't have an id that
 * is known before then, so this goes by what they say and how many of them there are.
 */
const usePendingMessages = ({ transmit, refresh }: Connection) => {
  // Not only state, because responses can come in faster than it renders
  const latest = useRef<Pending[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const nextId = useRef(0);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const update = (messages: Pending[]) => {
    latest.current = messages;
    setPending(messages);
  };

  const setStatus = (id: number, status: Pending['status']) => {
    update(latest.current.map((other) => (other.id === id ? { ...other, status } : other)));
    clearTimeout(timers.current.get(id));
    if (status !== 'failed')
      timers.current.set(
        id,
        setTimeout(() => setStatus(id, 'failed'), TIMEOUT)
      );
  };

  const remove = (message: Pending) => {
    clearTimeout(timers.current.get(message.id));
    update(latest.current.filter(({ id }) => id !== message.id));
  };

  const send = (message: Pick<Pending, 'to' | 'convid' | 'content'>, isConnected: boolean) => {
    const status = isConnected ? 'sending' : 'checking';
    const added: Pending = { ...message, id: nextId.current++, status };
    update([...latest.current, added]);
    setStatus(added.id, status);
    if (isConnected) transmit(added);
  };

  const retry = (id: number) => {
    setStatus(id, 'checking');
    refresh();
  };

  /** One of your messages came back. */
  const confirm = ({ to, content }: MessageProps) => {
    const sent = latest.current.find((other) => other.to === to && other.content === content);
    if (sent) remove(sent);
  };

  /** Some can have been saved without hearing about it, which are the ones that are new. */
  const reconcile = (before: UserCardProps[], after: UserCardProps[]) => {
    const saved = new Map<string, number>();
    for (const message of latest.current) {
      const key = `${message.to} ${message.content}`;
      const left = saved.get(key) ?? count(after, message) - count(before, message);
      saved.set(key, left - 1);
      if (left > 0) {
        remove(message);
      } else if (message.status === 'checking') {
        setStatus(message.id, 'sending');
        // The conversation can have been started since then, on another device or by them
        const convid = after.find(({ id }) => id === message.to)?.convid ?? message.convid;
        transmit({ ...message, convid });
      }
    }
  };

  return { pending, send, retry, confirm, reconcile };
};

export default usePendingMessages;
