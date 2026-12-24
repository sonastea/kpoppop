import { faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Description, Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import {
  cardClassName,
  headingClassName,
  inputClassName,
  primaryClassName,
  secondaryClassName,
} from './styles';

type ReportModalProps = {
  /** What is being reported, e.g. "comment". */
  subject: string;
  send: (description: string) => Promise<{ statusCode?: number; message: string }>;
  onClose: () => void;
  /** Milliseconds after the report was sent. Stays open when left out. */
  closeAfter?: number;
};

/** Mount this for as long as something is being reported, with a `key` for what that is. */
const ReportModal = ({ subject, send, onClose, closeAfter }: ReportModalProps) => {
  const [status, setStatus] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [message, setMessage] = useState('');
  const panelRef = useRef(null);
  const isOpen = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ description: string }>();

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      clearTimeout(closeTimer.current);
    };
  }, []);

  const submit = handleSubmit(async ({ description }) => {
    setStatus('sending');
    try {
      const response = await send(description);
      // The modal can be closed while the report is being sent
      if (!isOpen.current) return;
      if (response.statusCode === 403) {
        toast.error('You must be logged in to do that!');
        onClose();
      } else {
        setMessage(response.message);
      }
    } finally {
      if (isOpen.current) {
        setStatus('sent');
        if (closeAfter) closeTimer.current = setTimeout(onClose, closeAfter);
      }
    }
  });

  return (
    <Dialog open onClose={onClose} className="relative z-100" initialFocus={panelRef}>
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className={`${cardClassName} relative w-full max-w-lg p-6`} ref={panelRef}>
          <button
            aria-label={`Report ${subject}`}
            onClick={onClose}
            type="button"
            className="absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-full
              hover:bg-raised"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <DialogTitle className={headingClassName}>Report {subject}</DialogTitle>
          <div className="p-2" />

          {status !== 'writing' ? (
            <>
              <p className="mb-4 border-b pb-3 text-center font-bold">
                {status === 'sending' ? <FontAwesomeIcon icon={faSpinner} spin /> : message}
              </p>
              <Description className="text-center text-muted">
                Thanks for helping and providing fellow kpoppers with a clean, fun, and safe
                community.
              </Description>
            </>
          ) : (
            <form className="grid gap-2" onSubmit={submit}>
              <textarea
                placeholder="Description of the report"
                aria-label="Description of the report"
                className={`${inputClassName} min-h-28`}
                {...register('description', { required: true })}
              />

              {errors.description && <span className="text-error">This field is required</span>}

              <div className="flex justify-end gap-2">
                <button className={secondaryClassName} type="button" onClick={onClose}>
                  Cancel
                </button>
                <button className={primaryClassName} type="submit">
                  Report
                </button>
              </div>
            </form>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default ReportModal;
