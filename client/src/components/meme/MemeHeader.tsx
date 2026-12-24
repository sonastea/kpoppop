import Avatar from 'components/Avatar';
import { DAY } from 'Global.d';
import MemeMenu, { type MemeMenuProps } from './MemeMenu';

type MemeHeaderProps = MemeMenuProps & {
  author: { username: string; photo?: string | null };
  createdAt: string;
};

const MemeHeader = ({ author, createdAt, ...menu }: MemeHeaderProps) => (
  <header className="@container -mr-2 flex items-center gap-2">
    <div className="relative min-w-0 pl-11 @sm:flex @sm:items-center @sm:gap-2">
      <a className="block truncate font-bold hover:text-accent" href={`/user/${author.username}`}>
        <span
          aria-hidden
          className="absolute top-1/2 left-0 grid size-9 -translate-y-1/2 place-items-center
            rounded-full bg-tint font-display text-lg text-accent uppercase"
        >
          {author.photo ? (
            <Avatar photo={author.photo} alt="" className="size-9 rounded-full object-cover" />
          ) : (
            Array.from(author.username)[0]
          )}
        </span>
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
