import { Spinner } from 'components/Icon';
import type { MessageProps, OlderStatus } from 'components/user/Messages';
import useGlideToEnd from 'hooks/useGlideToEnd';
import { memo, type UIEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dayName } from 'utils/format';
import { moveFrom, rise } from 'utils/motion';
import { BUBBLE_DURATION, isOnlyEmoji } from './bubble';
import ChatIntro from './ChatIntro';
import JumpToLatest from './JumpToLatest';
import Message from './Message';
import PendingMessage from './PendingMessage';
import TypingIndicator from './TypingIndicator';
import { hasOwnStatus, type Pending } from './usePendingMessages';

type MessagesListProps = {
  /** Your own id. */
  userId?: number;
  messages: MessageProps[];
  /** Yours that the server doesn't have yet. */
  pending: Pending[];
  /** The ids of the messages that the ones that were pending are now, or 0 when that isn't known. */
  savedAs: Map<number, number>;
  /** The chat server hasn't sent the inbox yet. */
  isPartial: boolean;
  /** Whether there can be messages before these ones, which `onLoadOlder` adds. */
  hasOlder: boolean;
  olderStatus?: OlderStatus;
  onLoadOlder: () => void;
  /** Who the conversation is with. */
  name: string;
  username: string;
  photo?: string;
  isTyping: boolean;
  onRetry: (id: number) => void;
  onDiscard: (id: number) => void;
  /** Whether the latest messages are on the screen, at first and each time that changes. */
  onFollow: (isFollowing: boolean) => void;
};

const HOUR = 3600000;
/** How many messages to show at first, and to add when somebody scrolls up to the oldest one. */
const PAGE = 50;
/** How close to the oldest one that is, in pixels. */
const NEAR_TOP = 800;

/** How close to the end somebody still follows the conversation, in pixels. */
const NEAR_END = 80;

type Written = Pick<MessageProps, 'from' | 'fromSelf' | 'createdAt'>;

const isSameDay = (a: Written, b: Written) =>
  new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString();
/** Whether somebody took so long to write the next one that it's good to know when this one was. */
const isPauseBetween = (message: Written, next: Written) =>
  !isSameDay(message, next) || Date.parse(next.createdAt) - Date.parse(message.createdAt) > HOUR;
/** Notes to yourself are on the other side, like those of somebody else. */
const isBy = (user: number | undefined, { from, fromSelf }: Written) => from === user && !fromSelf;
const beforeLatest = (messages: MessageProps[]) => Math.max(0, messages.length - PAGE);
/**
 * Your latest message that they've seen, so they've seen the ones before it too. There is none once
 * they said something after it, which already tells you.
 */
const findSeen = (user: number | undefined, messages: MessageProps[]) => {
  let index = messages.length - 1;
  while (index >= 0 && isBy(user, messages[index])) {
    if (messages[index].read) return index;
    index--;
  }
  return -1;
};
/** Where everything in the list is. */
const topsOf = (list: HTMLElement) =>
  new Map<Element, number>(
    [...list.children].map((item) => [item, (item as HTMLElement).offsetTop])
  );
/** How many messages were added before the one that was first, or -1 when that one is gone. */
const countAdded = (first: MessageProps | undefined, messages: MessageProps[]) =>
  first?.id ? messages.findIndex(({ id }) => id === first.id) : 0;

// Memoized so that typing a message doesn't render the whole conversation on every key
const MessagesList = memo((props: MessagesListProps) => {
  const { userId, messages, pending, savedAs, isPartial, hasOlder, olderStatus, onLoadOlder } =
    props;
  const { name, username, photo, isTyping, onRetry, onDiscard, onFollow } = props;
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

  const { glide, stop, isGliding } = useGlideToEnd(listRef);
  /** Whether to follow new messages, or somebody is reading what was said before. */
  const isAtBottom = useRef(true);
  /** The latest message from when somebody scrolled up. */
  const [lastSeen, setLastSeen] = useState<MessageProps>();
  const setAtBottom = (isNow: boolean) => {
    if (isAtBottom.current === isNow) return;
    isAtBottom.current = isNow;
    onFollow(isNow);
  };
  useEffect(() => onFollow(true), []);
  const follow = () => {
    setAtBottom(true);
    setLastSeen(undefined);
  };
  /** Only there once they typed something, and stays to give back its space slowly. */
  const hasTyped = useRef(false);
  hasTyped.current ||= isTyping;
  const typingRef = useRef<HTMLLIElement>(null);
  /** Without who is typing, which comes and goes below what somebody reads. */
  const heightOf = (list: HTMLElement) =>
    list.scrollHeight - (typingRef.current?.offsetHeight ?? 0);
  const previousTop = useRef(0);
  const previous = useRef<{
    height: number;
    /** How much space there is above the messages, when they don't fill the list. */
    space: number;
    scrollTop: number;
    /** Where everything is in the list, only while something can be deleted. */
    tops?: Map<Element, number>;
    hidden: number;
    isPartial: boolean;
    isTyping: boolean;
    pending: Pending[];
    first?: MessageProps;
    last?: MessageProps;
  }>(undefined);

  // Before it's painted, so that the conversation never shows up in the wrong place first
  useLayoutEffect(() => {
    const list = listRef.current!;
    const before = previous.current;
    const height = heightOf(list);
    const space = (list.firstElementChild as HTMLElement | null)?.offsetTop ?? 0;
    previous.current = {
      height,
      space,
      scrollTop: list.scrollTop,
      tops: pending.length ? topsOf(list) : undefined,
      hidden,
      isPartial,
      isTyping,
      pending,
      first: messages[0],
      last: messages[messages.length - 1],
    };

    const added = countAdded(before?.first, messages);
    // What somebody was reading isn't there anymore when it's less than 0
    if (before && (pending.length > before.pending.length || added < 0)) follow();
    const hasMoreAbove =
      before?.hidden !== hidden || before?.isPartial !== isPartial || added !== 0;

    if (!before || (isAtBottom.current && hasMoreAbove)) {
      stop();
      list.scrollTop = list.scrollHeight;
    } else if (isAtBottom.current) {
      const hasStopped = before.isTyping && !isTyping && before.height === height;
      // The list follows its end by itself while that gets closer
      if (!hasStopped) glide();
      const isDeleted =
        pending.length < before.pending.length && before.last === messages[messages.length - 1];
      if (isDeleted)
        // What was above it moves down, and what was below it can stay where it is
        moveFrom(list, (item) => {
          const top = before.tops?.get(item) ?? item.offsetTop;
          return top - before.scrollTop - (item.offsetTop - list.scrollTop);
        });
      else if (before.space > space) rise(list, before.space - space);
    } else if (hasMoreAbove) {
      list.scrollTop += height - before.height;
    }
    previous.current.scrollTop = list.scrollTop;
  }, [messages, pending, hidden, isPartial, isTyping]);

  // What somebody writes can get higher, and the keyboard of a phone takes space as well
  useEffect(() => {
    const list = listRef.current!;
    const observer = new ResizeObserver(() => {
      if (isAtBottom.current && !isGliding()) list.scrollTop = list.scrollHeight;
      const before = previous.current;
      if (before?.tops) Object.assign(before, { tops: topsOf(list), scrollTop: list.scrollTop });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [isGliding]);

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
    if (scrollHeight - scrollTop - clientHeight < NEAR_END) {
      follow();
      // It also moves on its own, but only down
    } else if (scrollTop < previousTop.current) {
      setAtBottom(false);
      setLastSeen((seen) => seen ?? messages[messages.length - 1]);
    }
    previousTop.current = scrollTop;

    // It can have changed since the last render, like when the window gets narrower
    if (previous.current) {
      previous.current.height = heightOf(list);
      previous.current.scrollTop = scrollTop;
    }
    showOlder(list);
  };

  const jumpToLatest = () => {
    // The button goes away. A mouse leaves the focus in what somebody is writing.
    if (document.activeElement?.id !== 'message-input')
      listRef.current?.focus({ preventScroll: true });
    follow();
    glide();
  };

  const lastId = previous.current?.last?.id;
  const knownUntil = lastId ? messages.findIndex(({ id }) => id === lastId) : -1;

  /** What you were sending that the server just confirmed, by where it is now. */
  const confirmed = new Map<number, Pending>();
  const unknown: Pending[] = [];
  for (const before of previous.current?.pending ?? []) {
    const savedId = savedAs.get(before.id);
    // It's still there, or it was deleted
    if (savedId === undefined || pending.some(({ id }) => id === before.id)) continue;
    const index = savedId ? messages.findIndex(({ id }) => id === savedId) : -1;
    if (index >= 0) confirmed.set(index, before);
    else if (!savedId) unknown.unshift(before);
  }
  // Replies can come with them
  for (let index = messages.length - 1; index > knownUntil && unknown.length; index--) {
    const { from, content } = messages[index];
    const match = unknown.findIndex((before) => from === userId && before.content === content);
    if (match >= 0) confirmed.set(index, unknown.splice(match, 1)[0]);
  }

  // Not what comes with the inbox, and not without ids because those can't be told apart
  const newFrom = previous.current?.isPartial ? 0 : knownUntil + 1;

  /** How long ago a message appeared, when that was just now. */
  const ageOf = (index: number, { fromSelf }: MessageProps) => {
    const before = confirmed.get(index);
    // Yours were already here while they were sending. Notes to yourself slide over instead.
    if (before) {
      const age = performance.now() - before.sentAt;
      return !fromSelf && age < BUBBLE_DURATION ? age : undefined;
    }
    return !confirmed.size && newFrom > 0 && index >= newFrom ? 0 : undefined;
  };

  /** What you're sending, as if it was already sent. Nothing moves then once it is. */
  const sending: Written = {
    from: userId ?? 0,
    fromSelf: false,
    createdAt: new Date().toISOString(),
  };
  const continues = (before: Written | undefined, message: Written) =>
    !!before && isBy(userId, before) === isBy(userId, message) && !isPauseBetween(before, message);
  const latest = messages[messages.length - 1];
  const latestSeen = findSeen(userId, messages);
  /** Whether the next bubble can join it: only emoji have none, and “Seen” would be in between. */
  const isJoinable = ({ content = '' }: MessageProps, index: number) =>
    index !== latestSeen && !isOnlyEmoji(content);

  const seen = lastSeen
    ? messages.findIndex(
        (message) => message === lastSeen || (message.id && message.id === lastSeen.id)
      )
    : -1;
  const unseen = seen < 0 ? [] : messages.slice(seen + 1).filter((m) => !isBy(userId, m));

  return (
    // Messages fade out into what is below them, but not the scrollbar
    <div
      className="relative flex min-h-0 flex-1 flex-col after:pointer-events-none after:absolute
        after:right-5 after:bottom-0 after:left-0 after:h-4 after:bg-linear-to-t after:from-page
        after:to-transparent"
    >
      <ul
        ref={listRef}
        // Keeps its own place when older messages are added, not every browser does. `relative` keeps
        // what is only for screen readers inside of it, that would make the page higher otherwise.
        // The messages are next to the box when there are only a few.
        className="messages-scroll-bar relative flex min-h-0 w-full flex-1 flex-col overflow-auto
          pt-3 -outline-offset-2 [overflow-anchor:none] *:shrink-0 md:animate-fade
          [&>:first-child]:mt-auto"
        aria-label={`Conversation with ${name}`}
        // Not every browser lets the keyboard scroll it otherwise
        tabIndex={0}
        onScroll={handleScroll}
        // Whoever scrolls is in charge, a tap isn't that
        onWheel={({ deltaY }) => deltaY < 0 && stop()}
        onTouchMove={stop}
        onKeyDown={stop}
        onMouseDown={({ target, currentTarget }) => target === currentTarget && stop()}
      >
        {!hasStatus.current && hidden === 0 && !isPartial && (
          <ChatIntro
            name={name}
            username={username}
            photo={photo}
            isEmpty={!messages.length && !pending.length}
          />
        )}
        {hasStatus.current && hidden === 0 && (
          <li className="flex h-12 items-center justify-center px-4 text-sm text-muted">
            <div role="status">
              {olderStatus === 'loading' && (
                <>
                  <Spinner />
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
        {messages.slice(hidden).map((message, i) => {
          const index = hidden + i;
          // Like when it isn't loaded, nobody can see what it would join
          const before = i > 0 ? messages[index - 1] : undefined;
          const next = messages[index + 1] ?? (pending.length ? sending : undefined);

          return (
            <Message
              key={message.id || `index-${index}`}
              message={message}
              name={name}
              username={username}
              photo={photo}
              isMine={isBy(userId, message)}
              day={before && isSameDay(before, message) ? undefined : dayName(message.createdAt)}
              isContinued={!!before && continues(before, message) && isJoinable(before, index - 1)}
              isLast={!next || !continues(message, next)}
              showTime={!next || isPauseBetween(message, next)}
              isSeen={index === latestSeen}
              wasSending={confirmed.has(index)}
              crossesOver={message.fromSelf && confirmed.has(index)}
              age={ageOf(index, message)}
            />
          );
        })}
        {pending.map((message, index) => (
          <PendingMessage
            key={`pending-${message.id}`}
            message={message}
            day={index === 0 && !(latest && isSameDay(latest, sending)) ? 'Today' : undefined}
            isContinued={
              index > 0
                ? !hasOwnStatus(pending[index - 1]) && !isOnlyEmoji(pending[index - 1].content)
                : continues(latest, sending) && isJoinable(latest, messages.length - 1)
            }
            isLast={index === pending.length - 1}
            onRetry={onRetry}
            onDiscard={onDiscard}
          />
        ))}
        {hasTyped.current && (
          <TypingIndicator
            // Their message takes its place, which it shouldn't slowly make room for
            key={`typing-${[...messages].reverse().find((m) => !isBy(userId, m))?.id}`}
            ref={typingRef}
            name={name}
            username={username}
            photo={photo}
            isTyping={isTyping}
          />
        )}
      </ul>
      <JumpToLatest isVisible={!!lastSeen} unseen={unseen.length} onClick={jumpToLatest} />
    </div>
  );
});

export default MessagesList;
