import { Ref } from 'react';
import { MessageModalProps } from './MessagesList';

const Message = ({
  daysFromNow,
  message,
  mostRecent,
  showDate,
  ref,
}: MessageModalProps & { ref: Ref<HTMLLIElement> }) => {
  const userID = Number(localStorage.getItem('userID'));
  const isAuthor = message.from === userID && !message.fromSelf;

  const format = (options?: Intl.DateTimeFormatOptions) =>
    new Date(message.createdAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      ...options,
    });
  const date =
    daysFromNow < 7 ? format() : format({ year: 'numeric', month: 'short', day: 'numeric' });
  const latestDate = daysFromNow !== 0 && daysFromNow < 7 ? format({ weekday: 'short' }) : date;

  return (
    <li
      className={`${mostRecent ? 'pb-2' : 'pb-1'} group flex wrap-anywhere whitespace-break-spaces
        ${isAuthor ? 'flex-row-reverse' : 'flex-row'}`}
      ref={mostRecent ? ref : null}
    >
      <div className={`flex max-w-[85%] flex-col text-right ${isAuthor ? 'pr-2' : 'pl-2'}`}>
        <div
          className={`inline-block rounded-xl p-2 px-3 text-left text-xs sm:text-xl ${
            isAuthor
              ? 'ml-auto self-end rounded-br-sm bg-once-400'
              : 'self-start rounded-bl-sm bg-gray-300/80'
            }`}
        >
          <p>{message.content}</p>
        </div>
        {mostRecent && (
          <div
            className={`mx-1 flex-1 content-center text-xs sm:text-sm ${
              isAuthor ? 'text-end' : 'text-start'
            }`}
          >
            <small className="text-gray-500">{latestDate}</small>
          </div>
        )}
      </div>
      {!showDate && !mostRecent && (
        <div
          className={`mx-3 flex-1 content-center text-xs opacity-0 transition-all duration-300
          group-hover:opacity-100 sm:text-sm ${isAuthor ? 'text-start' : 'text-end'}`}
        >
          <small className="text-gray-500">{date}</small>
        </div>
      )}
    </li>
  );
};

export default Message;
