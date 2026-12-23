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
    <div className="border border-slate-300 p-4">
      <div className="flex rounded-lg bg-white shadow-xs">
        <div className="flex-1">
          <textarea
            autoFocus
            id="message-input"
            className="block w-full overflow-hidden bg-transparent px-4 py-4 whitespace-nowrap
              outline-hidden"
            placeholder="Start a new message"
            style={{ resize: 'none' }}
            rows={1}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>
        <div className="flex content-center items-center p-2">
          <div className="flex-1">
            <button
              className="inline-block h-10 w-10 rounded-full hover:bg-once-200/75"
              onClick={sendMessage}
            >
              <span className="inline-block align-text-bottom">
                <svg style={{ width: '24px', height: '24px' }} viewBox="0 0 24 24">
                  <path
                    fill="#ff5fa2"
                    d="M3 20V4L22 12M5 17L16.85 12L5 7V10.5L11 12L5 13.5M5 17V7 13.5Z"
                  />
                </svg>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessageInputBox;
