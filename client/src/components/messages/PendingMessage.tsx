import { bubbleClassName, spacingClassName } from './bubble';
import DayDivider from './DayDivider';
import type { Pending } from './usePendingMessages';

type PendingMessageProps = {
  message: Pending;
  /** The same as those of a `Message`, so that nothing moves when that takes its place. */
  day?: string;
  isContinued: boolean;
  isLast: boolean;
  onRetry: (id: number) => void;
  onDiscard: (id: number) => void;
};

/** One of your messages that the server hasn't confirmed yet. */
const PendingMessage = (props: PendingMessageProps) => {
  const { message, day, isContinued, isLast, onRetry, onDiscard } = props;
  const { content, status } = message;
  const hasFailed = status === 'failed';

  return (
    <li
      className={`${spacingClassName(isLast)} flex flex-row-reverse flex-wrap wrap-anywhere
        whitespace-break-spaces`}
    >
      {day && <DayDivider>{day}</DayDivider>}
      <div
        className="flex max-w-[min(85%,34rem)] origin-bottom-right animate-bubble flex-col items-end
          pr-4"
      >
        <p className={bubbleClassName({ text: content, isMine: true, isContinued, hasFailed })}>
          <span className="sr-only">You: </span>
          {content}
        </p>
        {hasFailed ? (
          <p role="alert" className="mx-1 mt-1 text-xs text-error">
            Not sent.{' '}
            <button
              type="button"
              className="min-h-6 font-bold underline"
              onClick={() => onRetry(message.id)}
            >
              Try again
            </button>{' '}
            or{' '}
            <button
              type="button"
              className="min-h-6 font-bold underline"
              onClick={() => onDiscard(message.id)}
            >
              discard
            </button>
          </p>
        ) : (
          isLast && (
            // Most are sent before anybody could read this
            <p className="mx-1 mt-1 animate-fade text-xs text-muted [animation-delay:700ms]">
              Sending…
            </p>
          )
        )}
      </div>
    </li>
  );
};

export default PendingMessage;
