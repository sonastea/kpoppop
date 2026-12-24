import Avatar from 'components/Avatar';
import { cardClassName } from 'components/styles';
import { MessageProps } from 'components/user/Messages';
import { Conversation, EventType } from 'proto/ipc/ts/messages';
import { shortDate } from 'utils/format';
import MessagesSocket, { sendEvent } from './socket';

export interface UserCardProps extends Conversation {
  messages: MessageProps[];
}

const UserCard = ({
  convid,
  user,
  isOpen,
  setRecipient,
}: {
  convid: string;
  user: UserCardProps;
  isOpen: boolean;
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
      className={`${cardClassName} flex cursor-pointer p-3 transition-colors duration-150
        ${isOpen ? 'border-accent! bg-tint' : 'hover:bg-raised'}`}
      onClick={openConversation}
    >
      <div className="shrink-0">
        <Avatar
          photo={user.photo}
          username={user.username}
          alt=""
          // On top of the color of an open conversation
          className={`h-12 w-12 rounded-full object-cover ${isOpen ? 'bg-card' : 'bg-tint'}`}
        />
      </div>
      <div className="flex w-full min-w-0 flex-col">
        <div className="flex w-full gap-2 pl-3">
          <div className="flex-auto truncate">
            {/* Clicks end up at the card, this is for keyboards */}
            <button
              type="button"
              data-conversation={user.id}
              aria-current={isOpen}
              className="max-w-full truncate rounded font-semibold"
            >
              <span>{user.displayname || user.username}</span>
            </button>
          </div>
          <small className="flex h-6 shrink-0 text-muted">
            {latest && shortDate(latest.createdAt)}
          </small>
        </div>
        <div className="flex w-full min-w-0 pl-3">
          <div className="flex h-6 min-w-0 flex-auto">
            <span className="h-6 truncate whitespace-pre text-muted">{latest?.content}</span>
          </div>
          {user.unread > 0 && (
            <small
              className="ml-2 h-5 min-w-5 shrink-0 self-center rounded-full bg-primary px-1
                text-center text-xs leading-5 font-bold text-on-primary"
            >
              {user.unread}
              <span className="sr-only"> unread</span>
            </small>
          )}
        </div>
      </div>
    </li>
  );
};

export default UserCard;
