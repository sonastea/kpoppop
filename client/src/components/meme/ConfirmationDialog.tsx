import ConfirmDialog from 'components/ConfirmDialog';
import { hideMeme, removeMeme } from './MemeAPI';

export type MemeAction = 'remove' | 'hide';

type ConfirmationDialogProps = {
  action: MemeAction;
  memeId: number;
  title: string;
  onClose: () => void;
  onSuccess: (id: number, action: MemeAction) => void;
};

const ConfirmationDialog = (props: ConfirmationDialogProps) => {
  const { action, memeId, title, onClose, onSuccess } = props;
  const hiding = action === 'hide';
  const label = hiding ? 'Hide meme' : 'Remove meme';

  const confirm = async () => {
    if (hiding) {
      const result = await hideMeme(String(memeId));
      if (result.id !== memeId || result.active !== false) throw new Error();
    } else {
      const result = await removeMeme(memeId);
      if (!result.success) throw new Error();
    }
  };

  return (
    <ConfirmDialog
      title={`${label}?`}
      label={label}
      pendingLabel={hiding ? 'Hiding…' : 'Removing…'}
      confirm={confirm}
      failed={`Couldn’t ${action} this meme. Please try again.`}
      onClose={onClose}
      onConfirmed={() => onSuccess(memeId, action)}
    >
      <p className="font-bold wrap-anywhere">{title}</p>
      <p className="mt-2 text-muted">
        {hiding
          ? `This hides the post and its comments. Restore #${memeId} in the admin panel.`
          : 'This removes your post and its comments from public view.'}
      </p>
    </ConfirmDialog>
  );
};

export default ConfirmationDialog;
