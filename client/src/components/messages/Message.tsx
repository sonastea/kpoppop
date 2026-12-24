import { MessageModalProps } from './MessagesList';

const Message = ({ daysFromNow, message, mostRecent, showDate, name }: MessageModalProps) => {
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
    >
      <div className={`flex max-w-[85%] flex-col text-right ${isAuthor ? 'pr-4' : 'pl-4'}`}>
        <div
          className={`inline-block rounded-2xl px-4 py-2 text-left ${
            isAuthor
              ? 'ml-auto self-end rounded-br-sm bg-primary font-semibold text-on-primary'
              : 'self-start rounded-bl-sm bg-raised'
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
};

export default Message;
