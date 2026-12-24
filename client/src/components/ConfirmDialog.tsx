import { Description } from '@headlessui/react';
import { ReactNode, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import Modal from './Modal';
import { dangerClassName, primaryClassName, secondaryClassName } from './styles';

type ConfirmDialogProps = {
  title: ReactNode;
  children: ReactNode;
  /** What the button does, e.g. "Delete". */
  label: string;
  /** Shown while it's being done, e.g. "Deleting…". */
  pendingLabel: string;
  /** Throw to show `failed` and let people try again. */
  confirm: () => Promise<void>;
  failed: string;
  /** Not everything that needs a question is destructive. */
  isDanger?: boolean;
  /** Once it's out of sight, so unmount it. */
  onClose: () => void;
  /** After `onClose`, when it was done. */
  onConfirmed?: () => void;
};

/** Mount this for as long as something has to be confirmed. */
const ConfirmDialog = (props: ConfirmDialogProps) => {
  const { title, children, label, pendingLabel, confirm, failed, isDanger = true } = props;
  const { onClose, onConfirmed } = props;
  const [open, setOpen] = useState(true);
  const [pending, setPending] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const isConfirmed = useRef(false);
  const isClosing = useRef(false);
  const isClosed = useRef(false);

  const close = () => {
    isClosing.current = true;
    setOpen(false);
  };

  const handleConfirm = async () => {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      await confirm();
      isConfirmed.current = true;
      if (isClosed.current) onConfirmed?.();
      else close();
    } catch {
      if (isClosing.current) toast.error(failed);
      setFailed(true);
      setPending(false);
    }
  };

  return (
    <Modal
      open={open}
      // Also while it's pending, because that can take long. It still happens then.
      onClose={close}
      afterClose={() => {
        isClosed.current = true;
        onClose();
        if (isConfirmed.current) onConfirmed?.();
      }}
      title={title}
    >
      <Description as="div">{children}</Description>
      {hasFailed && (
        <p role="alert" className="mt-2 text-error">
          {failed}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className={secondaryClassName} onClick={close}>
          {pending ? 'Close' : 'Cancel'}
        </button>
        <button
          type="button"
          className={isDanger ? dangerClassName : primaryClassName}
          // Not `disabled`, which would drop the focus out of the dialog
          aria-disabled={pending}
          onClick={handleConfirm}
        >
          {pending ? pendingLabel : label}
        </button>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;
