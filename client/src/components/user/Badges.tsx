import { faGem } from '@fortawesome/free-regular-svg-icons';
import { faGavel, faShield, faSquare, faStar } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IUserProps } from 'components/meme/InteractiveComments';
import { ReactNode, useState } from 'react';

const roles: Record<string, { name: string; icon: ReactNode }> = {
  ADMIN: {
    name: 'Admin',
    icon: (
      <span className="fa-layers">
        <FontAwesomeIcon className="fa-fw text-once" icon={faShield} />
        <FontAwesomeIcon className="fa-inverse fa-fw" transform="shrink-6" icon={faStar} />
      </span>
    ),
  },
  MODERATOR: {
    name: 'Moderator',
    icon: <FontAwesomeIcon className="text-blue-600" icon={faGavel} />,
  },
  VIP: {
    name: 'VIP',
    icon: (
      <span className="fa-layers">
        <FontAwesomeIcon className="text-green-500" transform="grow-4" icon={faSquare} />
        <FontAwesomeIcon className="fa-inverse" transform="shrink-4" icon={faGem} />
      </span>
    ),
  },
};

const Badges = ({ user }: { user: IUserProps }) => {
  const [showName, setShowName] = useState(false);
  const role = roles[user.role];
  const show = () => setShowName(true);
  const hide = () => setShowName(false);

  return (
    <div className="grid grid-rows-3">
      <span className="badge-bar">
        {role && (
          <span
            className="relative"
            onTouchStart={show}
            onTouchEnd={hide}
            onTouchCancel={hide}
            onMouseOver={show}
            onMouseLeave={hide}
          >
            {role.icon}
            {showName && (
              <span
                className="absolute top-6 left-0 z-100 rounded bg-zinc-800 p-1 text-sm text-gray-100
                  shadow-sm"
              >
                {role.name}
              </span>
            )}
          </span>
        )}
      </span>
      {user.status !== 'ACTIVE' && (
        <span className="text-red-500" title={user.status}>
          {user.status}
        </span>
      )}
    </div>
  );
};

export default Badges;
