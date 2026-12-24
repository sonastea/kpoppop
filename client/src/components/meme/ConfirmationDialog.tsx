import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  cardClassName,
  headingClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import { useState } from 'react';
import { hideMeme, removeMeme } from './MemeAPI';

export type MemeAction = 'remove' | 'hide';

type ConfirmationDialogProps = {
  action: MemeAction;
  memeId: number;
  title: string;
  onClose: () => void;
  onSuccess: (id: number, action: MemeAction) => void;
};

const ConfirmationDialog = ({
  action,
  memeId,
  title,
  onClose,
  onSuccess,
}: ConfirmationDialogProps) => {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const hiding = action === 'hide';
  const label = hiding ? 'Hide meme' : 'Remove meme';

  const handleConfirm = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      if (hiding) {
        const result = await hideMeme(String(memeId));
        if (result.id !== memeId || result.active !== false) throw new Error();
      } else {
        const result = await removeMeme(memeId);
        if (!result.success) throw new Error();
      }
    } catch {
      setPending(false);
      setError(`Couldn’t ${action} this meme. Please try again.`);
      return;
    }
    onClose();
    onSuccess(memeId, action);
  };

  return (
    <Dialog
      open
      onClose={() => !pending && onClose()}
      className="fixed inset-0 z-100 overflow-y-auto"
    >
      <div className="fixed inset-0 bg-black/50" aria-hidden />
      <div className="relative grid min-h-full place-items-center p-4">
        <DialogPanel className={`${cardClassName} w-full max-w-md p-6`}>
          <DialogTitle className={`${headingClassName} mb-3`}>{label}?</DialogTitle>
          <p className="font-bold wrap-anywhere">{title}</p>
          <p className="mt-2 text-muted">
            {hiding
              ? `This hides the post and its comments. Restore #${memeId} in the admin panel.`
              : 'This removes your post and its comments from public view.'}
          </p>
          {error && (
            <p role="alert" className="mt-2 text-error">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={secondaryClassName}
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className={primaryClassName}
              disabled={pending}
              onClick={handleConfirm}
            >
              {pending ? (hiding ? 'Hiding…' : 'Removing…') : label}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default ConfirmationDialog;
