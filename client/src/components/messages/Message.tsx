import Avatar from 'components/Avatar';
import type { MessageProps } from 'components/user/Messages';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { slideAcross } from 'utils/motion';
import { bubbleClassName, isOnlyEmoji, spacingClassName } from './bubble';
import DayDivider from './DayDivider';

type MessageModalProps = {
  message: MessageProps;
  name: string;
  /** Of who the conversation is with, next to what they said and what they've seen. */
  username: string;
  photo?: string;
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
  /** Whether it was sending until now, and didn't have a time yet. Only matters when it's added. */
  wasSending?: boolean;
  /**
   * How long ago it started to appear, in milliseconds. Yours can still be at it once the server has
   * them. Only matters when it's added.
   */
  age?: number;
};

// `toLocaleTimeString` makes a new one of these for each message, which takes longer than the rest
const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });

const Message = memo((props: MessageModalProps) => {
  const { message, name, username, photo, isMine, day } = props;
  const { isContinued, isLast, showTime, isSeen, crossesOver, wasSending, age } = props;
  // The next message would stop the animation otherwise
  const [appearedFor] = useState(age);
  // Only the first time, as it goes away while the next one is right below it
  const isConfirmed = useRef(wasSending);
  useEffect(() => {
    if (!showTime) isConfirmed.current = false;
  }, [showTime]);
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
          isMine ? 'origin-bottom-right items-end pr-4' : 'origin-bottom-left items-start pl-13'
        }
          ${appearedFor === undefined ? '' : 'animate-bubble'}`}
        style={appearedFor ? { animationDelay: `-${appearedFor}ms` } : undefined}
      >
        <div className="relative max-w-full">
          {!isMine && isLast && (
            <Avatar
              photo={photo}
              username={username}
              alt=""
              className="absolute bottom-0 -left-9 size-7 rounded-full bg-tint object-cover"
            />
          )}
          <div ref={bubbleRef} className={bubbleClassName({ text, isMine, isContinued })}>
            <p>
              <span className="sr-only">{isMine ? 'You' : name}: </span>
              {text}
            </p>
          </div>
        </div>
        {/* On one line, so that nothing moves for it below the latest message */}
        {(showTime || isSeen) && (
          <div className={`mx-1 mt-1 text-xs text-muted ${isLast ? '' : 'mb-1'}`}>
            {showTime && (
              <span className={isConfirmed.current ? 'animate-fade' : ''}>{sentAt}</span>
            )}
            {isSeen && (
              <span className="animate-fade">
                {showTime && ' · '}
                <span className="font-semibold text-accent">
                  <Avatar
                    photo={photo}
                    username={username}
                    alt=""
                    className="mr-1 inline-block size-4 rounded-full bg-tint object-cover"
                  />
                  Seen
                </span>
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
