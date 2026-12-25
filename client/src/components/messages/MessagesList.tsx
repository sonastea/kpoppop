import { MessageProps } from 'components/user/Messages';
import { memo, type UIEvent, useLayoutEffect, useRef, useState } from 'react';
import { smoothly } from 'utils/motion';
import Message from './Message';
import PendingMessage from './PendingMessage';
import type { Pending } from './usePendingMessages';

type MessagesListProps = {
  messages: MessageProps[];
  /** Yours that the server doesn't have yet. */
  pending: Pending[];
  /** Older messages are still on their way. */
  isPartial: boolean;
  /** Who the conversation is with. */
  name: string;
  onRetry: (id: number) => void;
};

const DAY = 86400000;
/** How many messages to show at first, and to add when somebody scrolls up to the oldest one. */
const PAGE = 50;
/** How close to the oldest one that is, in pixels. */
const NEAR_TOP = 800;

const dayOf = ({ createdAt }: MessageProps) => createdAt.split('T')[0];
const beforeLatest = (messages: MessageProps[]) => Math.max(0, messages.length - PAGE);

// Memoized so that typing a message doesn't render the whole conversation on every key
const MessagesList = memo(({ messages, pending, isPartial, name, onRetry }: MessagesListProps) => {
  const listRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  /** How many older messages aren't shown. Stays the same when a new one comes in. */
  const [hidden, setHidden] = useState(() => beforeLatest(messages));
  const [wasPartial, setWasPartial] = useState(isPartial);
  if (wasPartial && !isPartial) {
    setWasPartial(false);
    setHidden(beforeLatest(messages));
  }

  /** Whether to follow new messages, or somebody is reading what was said before. */
  const isAtBottom = useRef(true);
  const previousTop = useRef(0);
  const previous = useRef<{
    height: number;
    hidden: number;
    isPartial: boolean;
    pending: number;
  }>(undefined);

  // Before it's painted, so that the conversation never shows up in the wrong place first
  useLayoutEffect(() => {
    const list = listRef.current!;
    const before = previous.current;
    const height = list.scrollHeight;
    previous.current = { height, hidden, isPartial, pending: pending.length };

    if (before && pending.length > before.pending) isAtBottom.current = true;
    const hasMoreAbove = before?.hidden !== hidden || before?.isPartial !== isPartial;

    if (!before || (isAtBottom.current && hasMoreAbove)) {
      list.scrollTop = height;
    } else if (isAtBottom.current) {
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: smoothly() }));
    } else if (hasMoreAbove) {
      list.scrollTop += height - before.height;
    }
  }, [messages, pending, hidden, isPartial]);

  const handleScroll = ({ currentTarget: list }: UIEvent<HTMLUListElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = list;
    if (scrollHeight - scrollTop - clientHeight < 80) isAtBottom.current = true;
    // It also moves on its own, but only down
    else if (scrollTop < previousTop.current) isAtBottom.current = false;
    previousTop.current = scrollTop;

    if (hidden > 0 && scrollTop < NEAR_TOP) {
      // It can have changed since the last render, like when the window gets narrower
      if (previous.current) previous.current.height = scrollHeight;
      setHidden(Math.max(0, hidden - PAGE));
    }
  };

  const today = Date.parse(new Date().toISOString().split('T')[0]);

  return (
    <ul
      ref={listRef}
      // Keeps its own place when older messages are added, not every browser does
      className="messages-scroll-bar min-h-0 w-full flex-1 overflow-auto py-3 -outline-offset-2
        [overflow-anchor:none]"
      aria-label={`Conversation with ${name}`}
      // Not every browser lets the keyboard scroll it otherwise
      tabIndex={0}
      onScroll={handleScroll}
    >
      {messages.slice(hidden).map((message, index) => {
        const day = dayOf(message);
        const next = messages[hidden + index + 1];
        const daysFromNow = (today - Date.parse(day)) / DAY;
        const mostRecent = !next || dayOf(next) !== day;

        return (
          <Message
            key={hidden + index}
            daysFromNow={daysFromNow}
            message={message}
            mostRecent={mostRecent}
            showDate={mostRecent && daysFromNow === 0}
            name={name}
          />
        );
      })}
      {pending.map((message) => (
        <PendingMessage key={`pending-${message.id}`} message={message} onRetry={onRetry} />
      ))}
      <li ref={endRef} aria-hidden />
    </ul>
  );
});

export default MessagesList;
