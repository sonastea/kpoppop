import Avatar from 'components/Avatar';
import { DAY } from 'Global.d';
import MemeMenu, { type MemeMenuProps } from './MemeMenu';

type MemeHeaderProps = MemeMenuProps & {
  author: { username: string; photo?: string | null };
  createdAt: string;
};

const MemeHeader = ({ author, createdAt, ...menu }: MemeHeaderProps) => (
  <header className="@container -mr-2 flex items-center gap-2">
    <div className="relative min-w-0 pl-13 @sm:flex @sm:items-center @sm:gap-2">
      <a
        className="block truncate font-bold transition-colors duration-150 hover:text-accent"
        href={`/user/${author.username}`}
      >
        <Avatar
          photo={author.photo}
          username={author.username}
          alt=""
          className="absolute top-1/2 left-0 size-10 -translate-y-1/2 rounded-full bg-tint
            object-cover"
        />
        {author.username}
      </a>
      <time
        className="block shrink-0 text-sm text-muted"
        dateTime={createdAt}
        title={DAY(createdAt).format('MMM D, YYYY · h:mm A')}
      >
        {DAY(createdAt).fromNow()}
      </time>
    </div>
    <div className="ml-auto flex shrink-0 items-center gap-1">
      <MemeMenu {...menu} />
    </div>
  </header>
);

export default MemeHeader;
