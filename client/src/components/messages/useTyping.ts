import { useCallback, useEffect, useRef, useState } from 'react';

/** How often to say that somebody is still typing, in milliseconds. */
export const TYPING_INTERVAL = 3000;
/** How long it shows without hearing it again. Longer, or it would go away between two keys. */
export const TYPING_TIMEOUT = 6000;

/** Who is typing to you, by the id of the user. Stops by itself when they lose the connection. */
export const useTypingUsers = () => {
  const [typing, setTyping] = useState<Record<number, boolean>>({});
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const update = useCallback((user: number, isTyping: boolean) => {
    clearTimeout(timers.current.get(user));
    // The same object when nothing changes, to not render for it
    setTyping((typing) => (!!typing[user] === isTyping ? typing : { ...typing, [user]: isTyping }));
    if (isTyping)
      timers.current.set(
        user,
        setTimeout(() => update(user, false), TYPING_TIMEOUT)
      );
  }, []);

  return [typing, update] as const;
};

type Conversation = { convid: string; to: number };

/** Tells others that you're typing, without doing so for every key. */
export const useTypingSignal = (
  signal: (conversation: Conversation, isTyping: boolean) => void
) => {
  const current = useRef<Conversation & { sentAt: number }>(undefined);

  /** Without anything to say about it, because they get the message. */
  const reset = () => {
    current.current = undefined;
  };
  const stop = () => {
    if (current.current) signal(current.current, false);
    reset();
  };
  const type = (conversation: Conversation) => {
    const now = performance.now();
    const { convid, sentAt } = current.current ?? {};
    if (convid === conversation.convid && now - sentAt! < TYPING_INTERVAL) return;
    current.current = { ...conversation, sentAt: now };
    signal(conversation, true);
  };

  return { type, stop, reset };
};
