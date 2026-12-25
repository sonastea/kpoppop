import { faEyeSlash, faFlag, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import { isModerator, useAuth } from 'contexts/AuthContext';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { lazy, Suspense, useState } from 'react';
import type { MemeAction } from './ConfirmationDialog';
import useReportMemeStore from './hooks/useReportMeme';

const ConfirmationDialog = lazy(() => import('./ConfirmationDialog'));
const ReportMemeModal = lazy(() => import('./ReportMemeModal'));

export type MemeMenuProps = {
  authorId: number;
  memeId: number;
  title: string;
  standalone?: boolean;
  onRemoved: (id: number, action: MemeAction) => void;
};

const MemeMenu = ({ authorId, memeId, title, standalone, onRemoved }: MemeMenuProps) => {
  const { user } = useAuth();
  const [action, setAction] = useState<MemeAction>();
  const reporting = useReportMemeStore((state) => state.memeId === memeId);
  const reportingMeme = useReportMemeStore((state) => state.reportingMeme);
  const askToLogIn = useLoginPrompt((state) => state.ask);
  const ownPost = user?.id != null && user.id === authorId;
  const canHide = !ownPost && isModerator(user);

  const handleReport = () => {
    if (!user?.id) askToLogIn({ title: 'Log in to report this meme' });
    else reportingMeme(memeId);
  };

  return (
    <>
      {canHide && standalone && (
        <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted
            transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-line"
          onClick={() => setAction('hide')}
        >
          <FontAwesomeIcon icon={faEyeSlash} />
          Hide meme
        </button>
      )}
      <PopoverMenu label="Meme menu">
        {ownPost && (
          <MenuItem
            className="text-error"
            icon={<FontAwesomeIcon icon={faTrashCan} />}
            onClick={() => setAction('remove')}
          >
            Remove meme
          </MenuItem>
        )}
        {canHide && !standalone && (
          <MenuItem icon={<FontAwesomeIcon icon={faEyeSlash} />} onClick={() => setAction('hide')}>
            Hide meme
          </MenuItem>
        )}
        <MenuItem icon={<FontAwesomeIcon icon={faFlag} />} onClick={handleReport}>
          {user?.id ? 'Report meme' : 'Log in to report'}
        </MenuItem>
      </PopoverMenu>
      <Suspense>
        {reporting && <ReportMemeModal />}
        {action && (
          <ConfirmationDialog
            action={action}
            memeId={memeId}
            title={title}
            onClose={() => setAction(undefined)}
            onSuccess={onRemoved}
          />
        )}
      </Suspense>
    </>
  );
};

export default MemeMenu;
