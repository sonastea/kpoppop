import { faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import { Message } from 'proto/ipc/ts/messages';
import { KeyboardEvent } from 'react';
import MessagesSocket from './socket';
import { UserCardProps } from './UserCard';

const MessageInputBox = ({
  recipient,
  message,
  setMessage,
}: {
  recipient: UserCardProps;
  message: string;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
}) => {
  const { user } = useAuth();
  const ws = MessagesSocket((socket) => socket.ws);

  const sendMessage = () => {
    if (message === '' || !ws || !user?.id) return;

    const encoded = Message.encode({
      convid: recipient.convid,
      to: recipient.id,
      from: user.id,
      content: message,
      read: false,
      fromSelf: recipient.id === user.id,
      createdAt: new Date().toISOString(),
    }).finish();
    ws.send(encoded as Uint8Array<ArrayBuffer>);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.code === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex items-center gap-2 border-t p-3">
      <textarea
        autoFocus
        id="message-input"
        aria-label="Message"
        className="block w-full min-w-0 flex-1 resize-none overflow-hidden rounded-full bg-raised
          px-5 py-2.5 whitespace-nowrap outline-hidden placeholder:text-muted focus:ring-2
          focus:ring-once"
        placeholder="Start a new message"
        rows={1}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        aria-label="Send"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary
          text-on-primary transition-[background-color,scale] duration-150 ease-out
          hover:bg-primary-hover motion-safe:active:scale-95"
        onClick={sendMessage}
      >
        <FontAwesomeIcon icon={faPaperPlane} />
      </button>
    </div>
  );
};

export default MessageInputBox;
