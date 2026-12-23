import Avatar from 'components/Avatar';
import { MessageProps } from 'components/user/Messages';
import { Conversation, EventType } from 'proto/ipc/ts/messages';
import MessagesSocket, { sendEvent } from './socket';

export interface UserCardProps extends Conversation {
  messages: MessageProps[];
}

const UserCard = ({
  convid,
  user,
  setRecipient,
}: {
  convid: string;
  user: UserCardProps;
  setRecipient: (u: UserCardProps | null) => void;
}) => {
  const latest = user.messages?.slice(-1)[0];
  const ws = MessagesSocket((socket) => socket.ws);

  const openConversation = () => {
    setRecipient(user);
    if (ws) {
      sendEvent(ws, EventType.MARK_AS_READ, {
        convid,
        to: parseInt(localStorage.getItem('userID')!),
        from: user.id,
      });
    }
  };

  return (
    <li
      className="mx-2 mb-4 flex transform cursor-pointer overflow-x-auto rounded border bg-white p-4
        shadow-xs transition-transform duration-300 hover:scale-95 md:mx-0"
      onClick={openConversation}
    >
      <div className="shrink-0">
        <Avatar photo={user.photo} alt="profile" />
      </div>
      <div className="flex w-full min-w-0 flex-col">
        <div className="mx-2 flex w-full">
          <div className="flex-auto truncate">
            <span className="text-gray-800">{user.displayname || user.username}</span>
          </div>
          <small className="flex h-6 text-gray-600">
            {latest && new Date(latest.createdAt).toLocaleDateString()}
          </small>
        </div>
        <div className="mx-2 flex w-full min-w-0">
          <div className="flex h-6 min-w-0 flex-auto">
            <span className="h-6 truncate whitespace-pre text-gray-500">{latest?.content}</span>
          </div>
          {user.unread > 0 && (
            <small
              className="mx-2 inline-block h-4 w-4 shrink-0 self-center rounded-full bg-once-600
                text-center text-xs leading-4 text-white"
            >
              {user.unread}
            </small>
          )}
        </div>
      </div>
    </li>
  );
};

export default UserCard;
