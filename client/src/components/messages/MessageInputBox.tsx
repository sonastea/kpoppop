import { faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { KeyboardEvent, useRef } from 'react';
import { hasMouse } from 'utils/pointer';

type MessageInputBoxProps = {
  message: string;
  setMessage: (message: string) => void;
  onSend: (message: string) => void;
};

const MessageInputBox = ({ message, setMessage, onSend }: MessageInputBoxProps) => {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isBlank = message.trim() === '';

  const send = () => {
    if (isBlank) return;
    onSend(message);
    // The button has the focus after clicking it, and is disabled now
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter also picks a suggestion while writing Korean or Japanese
    if (e.code === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex items-end gap-2 border-t p-3">
      <textarea
        autoFocus={hasMouse()}
        ref={inputRef}
        id="message-input"
        aria-label="Message"
        // Grows with what is written, up to a few lines
        className="field-sizing-content max-h-36 min-h-11 w-full min-w-0 flex-1 resize-none
          overflow-y-auto rounded-3xl bg-raised px-5 py-2.5 wrap-anywhere -outline-offset-1
          outline-accent placeholder:text-muted focus:outline-2"
        placeholder="Write a message"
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
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary
          text-on-primary transition-[background-color,color,scale] duration-150 ease-out
          hover:bg-primary-hover disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted
          disabled:active:scale-100 motion-safe:active:scale-95"
        disabled={isBlank}
        onClick={send}
      >
        <FontAwesomeIcon icon={faPaperPlane} />
      </button>
    </div>
  );
};

export default MessageInputBox;
