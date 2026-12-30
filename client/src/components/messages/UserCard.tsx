import Avatar from 'components/Avatar';
import { MessageProps } from 'components/user/Messages';
import { Conversation, EventType } from 'proto/ipc/ts/messages';
import { memo } from 'react';
import { shortDate } from 'utils/format';
import MessagesSocket, { sendEvent } from './socket';

export interface UserCardProps extends Conversation {
  messages: MessageProps[];
}

type UserCardComponentProps = {
  convid: string;
  user: UserCardProps;
  isOpen: boolean;
  setRecipient: (u: UserCardProps | null) => void;
};

// Memoized so that a message only renders the card of its own conversation
const UserCard = memo(({ convid, user, isOpen, setRecipient }: UserCardComponentProps) => {
  const latest = user.messages?.slice(-1)[0];

  const openConversation = () => {
    setRecipient(user);
    // Once there is a connection, the inbox does this for the one that is open
    const { ws } = MessagesSocket.getState();
    if (ws?.readyState === 1) {
      sendEvent(ws, EventType.MARK_AS_READ, {
        convid,
        to: parseInt(localStorage.getItem('userID')!),
        from: user.id,
      });
    }
  };

  return (
    <li
      // Doesn't lay out the ones that are scrolled away, which can all move down for a new message.
      // What is in them is as high as the photo.
      className={`flex cursor-pointer border-b px-4 py-3 transition-colors duration-150
        [contain-intrinsic-size:auto_3rem] [content-visibility:auto]
        ${isOpen ? 'bg-tint' : 'hover:bg-raised'}`}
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
              // Long ones can only be different at the end
              title={user.username}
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
            <span
              className={`h-6 truncate whitespace-pre
                ${user.unread > 0 ? 'font-semibold text-ink' : 'text-muted'}`}
            >
              {latest?.content}
            </span>
          </div>
          {user.unread > 0 && (
            <small
              className="ml-2 h-5 min-w-5 shrink-0 animate-pop self-center rounded-full bg-primary
                px-1 text-center text-xs leading-5 font-bold text-on-primary"
            >
              <span key={user.unread} className="inline-block animate-appear">
                {user.unread > 99 ? '99+' : user.unread}
              </span>
              <span className="sr-only"> unread</span>
            </small>
          )}
        </div>
      </div>
    </li>
  );
});

export default UserCard;
