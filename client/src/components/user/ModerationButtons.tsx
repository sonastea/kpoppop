import { faBan, faGavel } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IUserProps } from 'components/meme/InteractiveComments';
import { MenuItemProps } from 'components/PopoverMenu';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { ComponentType, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { banUser, modUser, unbanUser, unmodUser } from './UserAPI';

/** Keep this outside of whatever opens and closes the buttons, so they don't forget changes. */
export const useModeration = (target: IUserProps) => {
  const [status, setStatus] = useState(target.status);
  const [isModded, setModded] = useState(isModerator(target));

  const run = async (action: typeof banUser, onSuccess: () => void) => {
    const data = await action({ userId: target.id });
    if (data.id) onSuccess();
    else toast.error('An error occurred.');
  };

  return {
    targetId: target.id,
    status,
    isModded,
    ban: () => run(banUser, () => setStatus('BANNED')),
    unban: () => run(unbanUser, () => setStatus('ACTIVE')),
    mod: () => run(modUser, () => setModded(true)),
    unmod: () => run(unmodUser, () => setModded(false)),
  };
};

type ModerationButtonsProps = {
  moderation: ReturnType<typeof useModeration>;
  Item: ComponentType<MenuItemProps>;
};

/** Shows only what the API lets the viewer do. */
const ModerationButtons = ({ moderation, Item }: ModerationButtonsProps) => {
  const { targetId, status, isModded, ban, unban, mod, unmod } = moderation;
  const { user } = useAuth();

  if (!isModerator(user) || user?.id === targetId) return null;

  return (
    <>
      {status === 'BANNED' ? (
        <Item
          label="unban-user"
          icon={<FontAwesomeIcon className="text-green-600" icon={faBan} />}
          onClick={unban}
        >
          Unban
        </Item>
      ) : (
        <Item
          label="ban-user"
          icon={<FontAwesomeIcon className="text-red-500" icon={faBan} />}
          onClick={ban}
        >
          Ban
        </Item>
      )}
      {user?.role === 'ADMIN' &&
        (isModded ? (
          <Item
            label="unmod-user"
            icon={
              <span className="fa-layers my-auto">
                <FontAwesomeIcon className="text-red-500" icon={faBan} />
                <FontAwesomeIcon size="xs" icon={faGavel} />
              </span>
            }
            onClick={unmod}
          >
            Unmod
          </Item>
        ) : (
          <Item
            label="mod-user"
            icon={<FontAwesomeIcon className="text-once-500" icon={faGavel} />}
            onClick={mod}
          >
            Mod
          </Item>
        ))}
    </>
  );
};

export default ModerationButtons;
