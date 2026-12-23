import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { faBan, faGavel, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import { isModerator, useAuth } from 'contexts/AuthContext';
import useRemoveMemeStore from 'hooks/useRemoveMeme';
import { toast } from 'react-toastify/unstyled';
import useReportMemeStore from './hooks/useReportMeme';
import { toggleMeme } from './MemeAPI';

const MemeMenu = ({ authorId, memeId }: { authorId: number; memeId: number }) => {
  const { user } = useAuth();
  const reportingMeme = useReportMemeStore((state) => state.reportingMeme);
  const confirmRemoval = useRemoveMemeStore((state) => state.open);

  const handleReport = () => {
    if (!user?.id) window.location.href = '/login';
    else reportingMeme(memeId);
  };

  const handleToggle = async () => toast.warning(JSON.stringify(await toggleMeme(memeId)));

  return (
    <PopoverMenu label="Meme menu">
      {user?.id === authorId ? (
        <MenuItem
          label="remove-meme"
          icon={<FontAwesomeIcon className="text-lg text-red-500" icon={faXmark} />}
          onClick={() => confirmRemoval(memeId)}
        >
          Remove
        </MenuItem>
      ) : (
        isModerator(user) && (
          <MenuItem
            label="toggle-meme"
            icon={
              <span className="fa-layers my-auto w-[18px]">
                <FontAwesomeIcon className="text-red-600" icon={faBan} />
                <FontAwesomeIcon size="xs" icon={faGavel} />
              </span>
            }
            onClick={handleToggle}
          >
            Toggle active
          </MenuItem>
        )
      )}
      <MenuItem
        label="report-meme"
        className={user?.id ? '' : 'cursor-not-allowed'}
        icon={<FontAwesomeIcon className="text-red-500" icon={faFlag} flip="horizontal" />}
        onClick={handleReport}
      >
        {user?.id ? 'Report meme' : 'Login to report'}
      </MenuItem>
    </PopoverMenu>
  );
};

export default MemeMenu;
