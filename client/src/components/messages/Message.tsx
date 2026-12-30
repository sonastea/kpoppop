import type { MessageProps } from 'components/user/Messages';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { slideAcross } from 'utils/motion';
import { bubbleClassName, isOnlyEmoji, spacingClassName } from './bubble';
import DayDivider from './DayDivider';

type MessageModalProps = {
  message: MessageProps;
  name: string;
  isMine: boolean;
  /** Which day it is, for the first message of it. */
  day?: string;
  /** Whether the one before it is by the same person, not long ago. */
  isContinued: boolean;
  /** Whether the one after it isn't. */
  isLast: boolean;
  /** Always shows when it was, instead of only while pointing at it. */
  showTime: boolean;
  /** Whether to say that they've seen it, which is only for the latest one they have. */
  isSeen: boolean;
  /** Whether it was on your side until now, while it was sending. Only matters when it's added. */
  crossesOver?: boolean;
  /**
   * How long ago it started to appear, in milliseconds. Yours can still be at it once the server has
   * them. Only matters when it's added.
   */
  age?: number;
};

// `toLocaleTimeString` makes a new one of these for each message, which takes longer than the rest
const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });

const Message = memo((props: MessageModalProps) => {
  const { message, name, isMine, day, isContinued, isLast, showTime, isSeen, crossesOver, age } =
    props;
  // The next message would stop the animation otherwise
  const [appearedFor] = useState(age);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const { content: text = '' } = message;
  const sentAt = time.format(new Date(message.createdAt));

  // Before it's painted, so that it never shows up on the other side first
  useLayoutEffect(() => {
    if (!crossesOver) return;
    const animation = slideAcross(bubbleRef.current!, isOnlyEmoji(text));
    return () => animation.cancel();
  }, []);

  return (
    <li
      className={`${spacingClassName(isLast)} group flex flex-wrap wrap-anywhere
        whitespace-break-spaces ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {day && <DayDivider>{day}</DayDivider>}
      <div
        className={`flex max-w-[min(85%,34rem)] flex-col ${
          isMine ? 'origin-bottom-right items-end pr-4' : 'origin-bottom-left items-start pl-4'
        }
          ${appearedFor === undefined ? '' : 'animate-bubble'}`}
        style={appearedFor ? { animationDelay: `-${appearedFor}ms` } : undefined}
      >
        <div ref={bubbleRef} className={bubbleClassName({ text, isMine, isContinued })}>
          <p>
            <span className="sr-only">{isMine ? 'You' : name}: </span>
            {text}
          </p>
        </div>
        {/* On one line, so that nothing moves for it below the latest message */}
        {(showTime || isSeen) && (
          <div className={`mx-1 mt-1 text-xs text-muted ${isLast ? '' : 'mb-1'}`}>
            {showTime && sentAt}
            {isSeen && (
              <span className="animate-fade">
                {showTime && ' · '}
                Seen
              </span>
            )}
          </div>
        )}
      </div>
      {!showTime && (
        <div
          className={`mx-3 flex-1 shrink-0 content-center text-xs whitespace-nowrap text-muted
          opacity-0 transition-opacity duration-150 group-hover:opacity-100 pointer-coarse:sr-only
          ${isMine ? 'text-end' : 'text-start'}`}
        >
          {sentAt}
        </div>
      )}
    </li>
  );
});

export default Message;
