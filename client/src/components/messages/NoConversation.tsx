import Avatar from 'components/Avatar';
import Crowd from 'components/Crowd';
import { overCrowdClassName, primaryClassName } from 'components/styles';
import type { UserCardProps } from './UserCard';

type NoConversationProps = {
  conversations: UserCardProps[];
  /** The one that was open before. */
  last?: UserCardProps;
  /** What is already written in that one. */
  draft?: string;
  setRecipient: (user: UserCardProps) => void;
};

/**
 * Takes the place of a conversation until one is opened. Phones only show the list.
 *
 * The recent one opens by itself when there is nothing unread. Otherwise this offers to open one,
 * because that tells the other person that you've seen what they wrote.
 */
const NoConversation = ({ conversations, last, draft, setRecipient }: NoConversationProps) => {
  const unread = conversations.reduce((sum, { unread }) => sum + unread, 0);
  const latest = conversations.find(({ unread }) => unread > 0);
  const person = latest ?? last;
  const name = person && (person.displayname || person.username);
  const message = person?.messages.slice(-1)[0];

  const text = () => {
    if (!person) {
      return conversations.length
        ? 'You’re all caught up.'
        : 'Enter their username to start a conversation.';
    }
    if (latest) {
      const count = `${unread > 99 ? '99+' : unread} unread ${unread === 1 ? 'message' : 'messages'}`;
      // Not as if all of them are from this person
      return unread > latest.unread ? `${count} in all your chats` : count;
    }
    if (draft?.trim()) return `Your draft: ${draft}`;
    return `${message?.from === person.id ? '' : 'You: '}${message?.content ?? ''}`;
  };

  return (
    // The crowd is `fixed`, this keeps it inside
    <div
      className="hidden min-w-0 flex-1 animate-fade overflow-hidden contain-layout
        [--crowd-left:0px] md:block"
    >
      <Crowd banner="kpoppop" />
      <div
        // Another one when it's about somebody else
        key={person?.id}
        className={`${overCrowdClassName} animate-fade px-8 pt-16 pb-8 lg:px-12`}
      >
        {person && (
          <Avatar
            photo={person.photo}
            username={person.username}
            alt=""
            className="mb-5 size-20 rounded-full bg-tint object-cover"
          />
        )}
        <h2
          className="line-clamp-3 max-w-[16ch] font-display text-4xl leading-none text-balance
            wrap-anywhere lg:text-5xl"
        >
          {latest
            ? `${name} wrote to you`
            : last
              ? `Pick up with ${name}`
              : conversations.length
                ? 'Pick a conversation'
                : 'Who are you messaging?'}
        </h2>
        <p className="mt-4 line-clamp-2 max-w-md text-lg text-pretty wrap-anywhere text-muted">
          {text()}
        </p>
        {person && (
          <button
            type="button"
            className={`${primaryClassName} mt-6`}
            onClick={() => setRecipient(person)}
          >
            {latest ? 'Open chat' : 'Continue chat'}
          </button>
        )}
      </div>
    </div>
  );
};

export default NoConversation;
