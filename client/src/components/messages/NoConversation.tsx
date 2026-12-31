import Crowd from 'components/Crowd';
import { overCrowdClassName, primaryClassName } from 'components/styles';
import type { UserCardProps } from './UserCard';

type NoConversationProps = {
  conversations: UserCardProps[];
  setRecipient: (user: UserCardProps) => void;
};

/** Takes the place of a conversation until one is opened. Phones only show the list. */
const NoConversation = ({ conversations, setRecipient }: NoConversationProps) => {
  const unread = conversations.reduce((sum, { unread }) => sum + unread, 0);
  const latest = conversations.find(({ unread }) => unread > 0);

  return (
    // The crowd is `fixed`, this keeps it inside
    <div
      className="hidden min-w-0 flex-1 animate-fade overflow-hidden contain-layout
        [--crowd-left:0px] md:block"
    >
      <Crowd />
      <div className={`${overCrowdClassName} px-8 pt-16 pb-8 lg:px-12`}>
        <h2 className="font-display text-4xl leading-none text-balance lg:text-5xl">
          {latest
            ? `${unread > 99 ? '99+' : unread} unread ${unread === 1 ? 'message' : 'messages'}`
            : conversations.length
              ? 'Pick a conversation'
              : 'Who are you messaging?'}
        </h2>
        <p className="mt-4 max-w-md text-lg text-pretty wrap-anywhere text-muted">
          {latest
            ? `Catch up with ${latest.displayname || latest.username}.`
            : conversations.length
              ? 'You’re all caught up.'
              : 'Enter their username to start a conversation.'}
        </p>
        {latest && (
          <button
            type="button"
            className={`${primaryClassName} mt-6`}
            onClick={() => setRecipient(latest)}
          >
            Open chat
          </button>
        )}
      </div>
    </div>
  );
};

export default NoConversation;
