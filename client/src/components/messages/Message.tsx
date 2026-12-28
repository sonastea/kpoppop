import type { MessageProps } from 'components/user/Messages';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { slideAcross } from 'utils/motion';

type MessageModalProps = {
  daysFromNow: number;
  message: MessageProps;
  name: string;
  mostRecent: boolean;
  showDate: boolean;
  /** Whether it was on your side until now, while it was sending. Only matters when it's added. */
  crossesOver?: boolean;
  /** Whether somebody just wrote it. Only matters when it's added. */
  isNew?: boolean;
};

// `toLocaleTimeString` makes a new one of these for each message, which takes longer than the rest
const formatter = (options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', ...options });
const time = formatter();
const weekdayAndTime = formatter({ weekday: 'short' });
const dateAndTime = formatter({ year: 'numeric', month: 'short', day: 'numeric' });

const Message = memo((props: MessageModalProps) => {
  const { daysFromNow, message, mostRecent, showDate, name, crossesOver, isNew } = props;
  // The next message would stop the animation otherwise
  const [appears] = useState(isNew);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const userID = Number(localStorage.getItem('userID'));
  const isAuthor = message.from === userID && !message.fromSelf;

  const isThisWeek = daysFromNow < 7;
  const sentAt = new Date(message.createdAt);
  const date = (isThisWeek ? time : dateAndTime).format(sentAt);
  const latestDate = daysFromNow !== 0 && isThisWeek ? weekdayAndTime.format(sentAt) : date;

  // Before it's painted, so that it never shows up on the other side first
  useLayoutEffect(() => {
    if (!crossesOver) return;
    const animation = slideAcross(bubbleRef.current!);
    return () => animation.cancel();
  }, []);

  return (
    <li
      className={`${mostRecent ? 'pb-2' : 'pb-1'} ${appears ? 'animate-appear' : ''} group flex
        wrap-anywhere whitespace-break-spaces ${isAuthor ? 'flex-row-reverse' : 'flex-row'}`}
    >
      <div className={`flex max-w-[85%] flex-col text-right ${isAuthor ? 'pr-4' : 'pl-4'}`}>
        <div
          ref={bubbleRef}
          className={`inline-block rounded-photocard px-4 py-2 text-left ${
            isAuthor
              ? 'ml-auto self-end rounded-br-none bg-primary font-semibold text-on-primary'
              : 'self-start rounded-bl-none bg-raised'
            }`}
        >
          <p>
            <span className="sr-only">{isAuthor ? 'You' : name}: </span>
            {message.content}
          </p>
        </div>
        {mostRecent && (
          <div
            className={`mx-1 mt-1 flex-1 content-center text-xs text-muted ${
              isAuthor ? 'text-end' : 'text-start'
            }`}
          >
            {latestDate}
          </div>
        )}
      </div>
      {!showDate && !mostRecent && (
        <div
          className={`mx-3 flex-1 shrink-0 content-center text-xs whitespace-nowrap text-muted
          opacity-0 transition-opacity duration-150 group-hover:opacity-100
          pointer-coarse:opacity-100 ${isAuthor ? 'text-start' : 'text-end'}`}
        >
          {date}
        </div>
      )}
    </li>
  );
});

export default Message;
