import Icon from 'components/Icon';
import { IconEyeOff, IconFlag, IconTrash } from 'components/icons';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import { quietButtonClassName } from 'components/styles';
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
          className={`${quietButtonClassName} h-10 gap-2 px-3 font-semibold text-muted
          hover:text-ink`}
          onClick={() => setAction('hide')}
        >
          <Icon icon={IconEyeOff} />
          Hide meme
        </button>
      )}
      <PopoverMenu label="Meme menu">
        {ownPost && (
          <MenuItem
            className="text-error"
            icon={<Icon icon={IconTrash} />}
            onClick={() => setAction('remove')}
          >
            Remove meme
          </MenuItem>
        )}
        {canHide && !standalone && (
          <MenuItem icon={<Icon icon={IconEyeOff} />} onClick={() => setAction('hide')}>
            Hide meme
          </MenuItem>
        )}
        <MenuItem icon={<Icon icon={IconFlag} />} onClick={handleReport}>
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
