import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { MessageProps, OlderStatus } from 'components/user/Messages';
import { memo, type UIEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { smoothly } from 'utils/motion';
import Message from './Message';
import PendingMessage from './PendingMessage';
import type { Pending } from './usePendingMessages';

type MessagesListProps = {
  messages: MessageProps[];
  /** Yours that the server doesn't have yet. */
  pending: Pending[];
  /** The chat server hasn't sent the inbox yet. */
  isPartial: boolean;
  /** Whether there can be messages before these ones, which `onLoadOlder` adds. */
  hasOlder: boolean;
  olderStatus?: OlderStatus;
  onLoadOlder: () => void;
  /** Who the conversation is with. */
  name: string;
  onRetry: (id: number) => void;
};

const HOUR = 3600000;
const DAY = 24 * HOUR;
/** How many messages to show at first, and to add when somebody scrolls up to the oldest one. */
const PAGE = 50;
/** How close to the oldest one that is, in pixels. */
const NEAR_TOP = 800;

const dayOf = ({ createdAt }: MessageProps) => createdAt.split('T')[0];
/** Whether somebody took so long to write the next one that it's good to know when this one was. */
const isPauseBetween = (message: MessageProps, next: MessageProps) =>
  dayOf(next) !== dayOf(message) ||
  Date.parse(next.createdAt) - Date.parse(message.createdAt) > HOUR;
const beforeLatest = (messages: MessageProps[]) => Math.max(0, messages.length - PAGE);
/** How many messages were added before the one that was first, or -1 when that one is gone. */
const countAdded = (first: MessageProps | undefined, messages: MessageProps[]) =>
  first?.id ? messages.findIndex(({ id }) => id === first.id) : 0;

// Memoized so that typing a message doesn't render the whole conversation on every key
const MessagesList = memo((props: MessagesListProps) => {
  const { messages, pending, isPartial, hasOlder, olderStatus, onLoadOlder, name, onRetry } = props;
  const listRef = useRef<HTMLUListElement>(null);
  /** How many older messages aren't shown. Stays the same when a new one comes in. */
  const [hidden, setHidden] = useState(() => beforeLatest(messages));
  const [wasPartial, setWasPartial] = useState(isPartial);
  const [first, setFirst] = useState(messages[0]);
  if (first !== messages[0]) {
    setFirst(messages[0]);
    const added = countAdded(first, messages);
    const max = beforeLatest(messages);
    // Older ones only load when somebody wants to see them, so those aren't hidden
    setHidden(added < 0 ? max : hidden && Math.min(hidden + added, max));
  }
  if (wasPartial && !isPartial) {
    setWasPartial(false);
    setHidden(beforeLatest(messages));
  }
  /** Stays after loading everything, because the messages would move without it. */
  const hasStatus = useRef(false);
  hasStatus.current ||= hasOlder;

  /** Whether to follow new messages, or somebody is reading what was said before. */
  const isAtBottom = useRef(true);
  const previousTop = useRef(0);
  const previous = useRef<{
    height: number;
    hidden: number;
    isPartial: boolean;
    pending: number;
    first?: MessageProps;
    last?: MessageProps;
  }>(undefined);

  // Before it's painted, so that the conversation never shows up in the wrong place first
  useLayoutEffect(() => {
    const list = listRef.current!;
    const before = previous.current;
    const height = list.scrollHeight;
    previous.current = {
      height,
      hidden,
      isPartial,
      pending: pending.length,
      first: messages[0],
      last: messages[messages.length - 1],
    };

    const added = countAdded(before?.first, messages);
    // What somebody was reading isn't there anymore when it's less than 0
    if (before && (pending.length > before.pending || added < 0)) isAtBottom.current = true;
    const hasMoreAbove =
      before?.hidden !== hidden || before?.isPartial !== isPartial || added !== 0;

    if (!before || (isAtBottom.current && hasMoreAbove)) {
      list.scrollTop = height;
    } else if (isAtBottom.current) {
      // Not with `scrollIntoView`, which scrolls the page as well
      requestAnimationFrame(() => list.scrollTo({ top: list.scrollHeight, behavior: smoothly() }));
    } else if (hasMoreAbove) {
      list.scrollTop += height - before.height;
    }
  }, [messages, pending, hidden, isPartial]);

  const showOlder = ({ scrollTop }: HTMLUListElement) => {
    if (scrollTop >= NEAR_TOP) return;
    if (hidden > 0) setHidden(Math.max(0, hidden - PAGE));
    // After it fails, only the button tries again
    else if (hasOlder && !olderStatus) onLoadOlder();
  };

  // There is nothing to scroll when the messages don't fill the list
  useEffect(() => showOlder(listRef.current!), [messages, hidden, hasOlder, olderStatus]);

  const retryOlder = () => {
    // Instead of the button, which goes away
    listRef.current?.focus({ preventScroll: true });
    onLoadOlder();
  };

  const handleScroll = ({ currentTarget: list }: UIEvent<HTMLUListElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = list;
    if (scrollHeight - scrollTop - clientHeight < 80) isAtBottom.current = true;
    // It also moves on its own, but only down
    else if (scrollTop < previousTop.current) isAtBottom.current = false;
    previousTop.current = scrollTop;

    // It can have changed since the last render, like when the window gets narrower
    if (previous.current) previous.current.height = scrollHeight;
    showOlder(list);
  };

  /** Your messages that the server just confirmed are the last ones. */
  const confirmed = Math.max(0, (previous.current?.pending ?? 0) - pending.length);

  // Not what comes with the inbox, and not without ids because those can't be told apart
  const lastId = previous.current?.isPartial ? 0 : previous.current?.last?.id;
  const newFrom = lastId ? messages.findIndex(({ id }) => id === lastId) + 1 : 0;

  const today = Date.parse(new Date().toISOString().split('T')[0]);

  return (
    <ul
      ref={listRef}
      // Keeps its own place when older messages are added, not every browser does. `relative` keeps
      // what is only for screen readers inside of it, that would make the page higher otherwise.
      className="messages-scroll-bar relative min-h-0 w-full flex-1 overflow-auto py-3
        -outline-offset-2 [overflow-anchor:none] md:animate-fade"
      aria-label={`Conversation with ${name}`}
      // Not every browser lets the keyboard scroll it otherwise
      tabIndex={0}
      onScroll={handleScroll}
    >
      {hasStatus.current && hidden === 0 && (
        <li className="flex h-12 items-center justify-center px-4 text-sm text-muted">
          <div role="status">
            {olderStatus === 'loading' && (
              <>
                <FontAwesomeIcon icon={faSpinner} spin />
                <span className="sr-only">Loading older messages</span>
              </>
            )}
            {olderStatus === 'failed' && (
              <>
                Older messages won’t load.{' '}
                <button
                  type="button"
                  className="min-h-6 font-bold text-ink underline"
                  onClick={retryOlder}
                >
                  Try again
                </button>
              </>
            )}
          </div>
        </li>
      )}
      {messages.slice(hidden).map((message, index) => {
        const day = dayOf(message);
        const next = messages[hidden + index + 1];
        const daysFromNow = (today - Date.parse(day)) / DAY;
        // What you're sending is from today too. It would move up once it's sent if this one still
        // had its time below it until then.
        const isBeforePending = pending.length > 0 && daysFromNow === 0;
        const mostRecent = next ? isPauseBetween(message, next) : !isBeforePending;

        return (
          <Message
            key={message.id || `index-${hidden + index}`}
            daysFromNow={daysFromNow}
            message={message}
            mostRecent={mostRecent}
            showDate={mostRecent && daysFromNow === 0}
            name={name}
            // Yours were already here while they were sending
            isNew={!confirmed && newFrom > 0 && hidden + index >= newFrom}
            // Notes to yourself end up on the other side
            crossesOver={message.fromSelf && hidden + index >= messages.length - confirmed}
          />
        );
      })}
      {pending.map((message) => (
        <PendingMessage key={`pending-${message.id}`} message={message} onRetry={onRetry} />
      ))}
    </ul>
  );
});

export default MessagesList;
