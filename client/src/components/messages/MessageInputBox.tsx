import Icon from 'components/Icon';
import { IconSend2 } from 'components/icons';
import { KeyboardEvent, useRef } from 'react';
import { hasMouse } from 'utils/pointer';

type MessageInputBoxProps = {
  /** Who it's for. */
  username: string;
  displayname?: string;
  /** Whether it has the focus once it's there. Never on phones, which would open their keyboard. */
  takesFocus: boolean;
  message: string;
  setMessage: (message: string) => void;
  onSend: (message: string) => void;
};

const MessageInputBox = (props: MessageInputBoxProps) => {
  const { username, displayname, takesFocus, message, setMessage, onSend } = props;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isBlank = message.trim() === '';

  const send = () => {
    if (isBlank) return;
    onSend(message);
    // The button has the focus after clicking it, and is disabled now
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter also picks a suggestion while writing Korean or Japanese
    if (e.code === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="px-3 pt-1 pb-3">
      <div
        className="relative flex items-end rounded-[1.375rem] border border-edge bg-card
          -outline-offset-1 outline-accent has-[textarea:focus]:outline-2"
      >
        {/* In place of a placeholder, which can't be cut off or have two styles. Still names the box
            once it's out of sight. */}
        <label
          htmlFor="message-input"
          className={`pointer-events-none absolute top-[0.5625rem] right-12 left-4 truncate
            text-muted ${message ? 'opacity-0' : ''}`}
        >
          Message <span className="font-semibold">{displayname || username}</span>
          {displayname && <span className="text-sm"> @{username}</span>}
        </label>
        <textarea
          autoFocus={takesFocus && hasMouse()}
          ref={inputRef}
          id="message-input"
          // Grows with what is written, up to a few lines
          className="field-sizing-content max-h-36 min-h-[2.625rem] min-w-0 flex-1 resize-none
            overflow-y-auto bg-transparent py-[0.5625rem] pl-4 wrap-anywhere outline-none"
          rows={1}
          // The chat server closes the connection for more than 16 KB
          maxLength={5000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          aria-label="Send"
          // Easier to hit than it looks
          className="relative m-1 grid size-[2.125rem] shrink-0 place-items-center rounded-full
            bg-primary text-on-primary transition-[background-color,color,scale] duration-150
            ease-out after:absolute after:-inset-1.5 hover:bg-primary-hover
            disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted
            disabled:active:scale-100 motion-safe:active:scale-90 motion-safe:disabled:scale-90"
          disabled={isBlank}
          onClick={send}
        >
          <Icon icon={IconSend2} />
        </button>
      </div>
    </div>
  );
};

export default MessageInputBox;
