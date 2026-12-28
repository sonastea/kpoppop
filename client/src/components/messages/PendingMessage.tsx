import type { Pending } from './usePendingMessages';

/** One of your messages that the server hasn't confirmed yet. */
const PendingMessage = ({
  message,
  onRetry,
}: {
  message: Pending;
  onRetry: (id: number) => void;
}) => (
  <li
    className="flex animate-appear flex-row-reverse pr-4 pb-2 wrap-anywhere whitespace-break-spaces"
  >
    <div className="flex max-w-[85%] flex-col items-end">
      <p
        className={`rounded-photocard rounded-br-none px-4 py-2 font-semibold ${
          message.status === 'failed' ? 'border border-error bg-card' : 'bg-primary text-on-primary'
          }`}
      >
        <span className="sr-only">You: </span>
        {message.content}
      </p>
      {message.status === 'failed' ? (
        <p role="alert" className="mx-1 mt-1 text-xs text-error">
          Not sent.{' '}
          <button
            type="button"
            className="min-h-6 font-bold underline"
            onClick={() => onRetry(message.id)}
          >
            Try again
          </button>
        </p>
      ) : (
        <p className="mx-1 mt-1 text-xs text-muted">Sending…</p>
      )}
    </div>
  </li>
);

export default PendingMessage;
