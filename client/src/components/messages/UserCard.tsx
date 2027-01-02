import Avatar from 'components/Avatar';
import Ellipsis from 'components/Ellipsis';
import Icon from 'components/Icon';
import { IconAlertTriangle, IconEye } from 'components/icons';
import { MessageProps } from 'components/user/Messages';
import { Conversation } from 'proto/ipc/ts/messages';
import { memo } from 'react';
import { shortDate } from 'utils/format';

export interface UserCardProps extends Conversation {
  messages: MessageProps[];
}

type UserCardComponentProps = {
  user: UserCardProps;
  isOpen: boolean;
  isTyping: boolean;
  /** Whether something you wrote to them wasn't sent. */
  hasUnsent: boolean;
  setRecipient: (u: UserCardProps) => void;
};

// Memoized so that a message only renders the card of its own conversation
const UserCard = memo((props: UserCardComponentProps) => {
  const { user, isOpen, isTyping, hasUnsent, setRecipient } = props;
  const latest = user.messages?.slice(-1)[0];
  /** Not notes to yourself, those are from who the conversation is with. */
  const isMine = !!latest && latest.from !== user.id;

  return (
    <li
      // Doesn't lay out the ones that are scrolled away, which can all move down for a new message.
      // What is in them is as high as the photo.
      className={`group relative flex cursor-pointer border-b px-4 py-3 transition-colors
        duration-150 [contain-intrinsic-size:auto_3rem] [content-visibility:auto]
        ${isOpen ? 'bg-tint' : 'hover:bg-raised'}`}
      onClick={() => setRecipient(user)}
    >
      {/* On the edge of the list: a line for the one that is open. A border, because that also shows
          in forced colors. */}
      <div
        className={`absolute top-1/2 left-0 -translate-y-1/2 rounded-r-full border-l-4 border-accent
          transition-[height] duration-200 ease-out motion-reduce:transition-none ${
            isOpen ? 'h-10' : 'h-0 group-hover:h-5 group-has-focus-visible:h-5'
          }`}
      />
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
              className={`max-w-full truncate rounded font-semibold ${isOpen ? 'text-accent' : ''}`}
            >
              <span>{user.displayname || user.username}</span>
            </button>
          </div>
          <small
            className={`flex h-6 shrink-0 ${
              user.unread > 0 ? 'font-semibold text-accent' : 'text-muted'
            }`}
          >
            {latest && shortDate(latest.createdAt)}
          </small>
        </div>
        <div className="flex w-full min-w-0 pl-3">
          <div className="flex h-6 min-w-0 flex-auto">
            {isTyping ? (
              <span className="h-6 animate-fade truncate text-accent">
                <Ellipsis>Typing</Ellipsis>
              </span>
            ) : hasUnsent ? (
              <span className="h-6 animate-fade truncate font-semibold text-error">
                <Icon className="mr-1" icon={IconAlertTriangle} />
                Unable to send
              </span>
            ) : (
              <span
                className={`h-6 truncate whitespace-pre
                  ${user.unread > 0 ? 'font-semibold text-ink' : 'text-muted'}`}
              >
                {isMine && 'You: '}
                {latest?.content}
              </span>
            )}
          </div>
          {isMine && latest.read && !isTyping && !hasUnsent && (
            <small className="ml-2 h-6 shrink-0 animate-fade leading-6 text-muted" title="Seen">
              <Icon icon={IconEye} />
              <span className="sr-only"> Seen</span>
            </small>
          )}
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
