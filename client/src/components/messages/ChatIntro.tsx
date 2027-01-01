import Avatar from 'components/Avatar';

type ChatIntroProps = { name: string; username: string; photo?: string; isEmpty: boolean };

/** Before the first message of a conversation. */
const ChatIntro = ({ name, username, photo, isEmpty }: ChatIntroProps) => (
  <li className="flex flex-col items-center px-6 pt-8 pb-4 text-center">
    <Avatar
      photo={photo}
      username={username}
      alt=""
      className="size-20 rounded-full bg-tint object-cover"
    />
    <p className="mt-3 max-w-full font-display text-3xl leading-none wrap-anywhere">{name}</p>
    {name !== username && <p className="mt-1 text-sm wrap-anywhere text-muted">@{username}</p>}
    <p className="mt-2 text-sm text-muted">
      {isEmpty ? 'Nothing here yet. Say hi!' : 'This is where your chat starts.'}
    </p>
  </li>
);

export default ChatIntro;
