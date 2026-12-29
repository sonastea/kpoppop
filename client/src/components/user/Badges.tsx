import { faGavel, faGem, faShieldHalved, IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IUserProps } from 'components/meme/InteractiveComments';

const roles: Record<string, { name: string; icon: IconDefinition }> = {
  ADMIN: { name: 'Admin', icon: faShieldHalved },
  MODERATOR: { name: 'Moderator', icon: faGavel },
  VIP: { name: 'VIP', icon: faGem },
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
          <FontAwesomeIcon icon={role.icon} />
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
