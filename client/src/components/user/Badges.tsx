import Icon, { type IconType } from 'components/Icon';
import { IconDiamond, IconGavel, IconShieldCheck } from 'components/icons';
import { IUserProps } from 'components/meme/InteractiveComments';

const roles: Record<string, { name: string; icon: IconType }> = {
  ADMIN: { name: 'Admin', icon: IconShieldCheck },
  MODERATOR: { name: 'Moderator', icon: IconGavel },
  VIP: { name: 'VIP', icon: IconDiamond },
};

const badgeClassName = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold';

/** What sets somebody apart. Nothing for most people. */
const Badges = ({ user }: { user: IUserProps }) => {
  const role = roles[user.role];
  if (!role && user.status === 'ACTIVE') return null;

  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {role && (
        <span className={`${badgeClassName} bg-tint text-accent`}>
          <Icon className="stroke-[2.5]" icon={role.icon} />
          {role.name}
        </span>
      )}
      {user.status !== 'ACTIVE' && (
        <span className={`${badgeClassName} bg-danger text-white capitalize`}>
          {user.status.toLowerCase()}
        </span>
      )}
    </div>
  );
};

export default Badges;
