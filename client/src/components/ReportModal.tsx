import { faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Description, Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';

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
      <div className="fixed inset-0 bg-black/30" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center">
        <DialogPanel className="w-full rounded-md bg-gray-200 p-6 md:w-3/4" ref={panelRef}>
          <button
            aria-label={`Report ${subject}`}
            onClick={onClose}
            type="button"
            className="fixed right-6 md:right-[15%]"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <DialogTitle className="text-2xl">Report {subject}</DialogTitle>
          <div className="p-4" />

          {status !== 'writing' ? (
            <>
              <p className="mb-4 border-b border-once-300 pb-2 text-center text-sm font-bold">
                {status === 'sending' ? <FontAwesomeIcon icon={faSpinner} spin /> : message}
              </p>
              <Description className="text-center">
                Thanks for helping and providing fellow kpoppers with a clean, fun, and safe
                community.
              </Description>
            </>
          ) : (
            <form className="grid gap-2" onSubmit={submit}>
              <textarea
                placeholder="Description of the report"
                className="rounded-md border border-once-300 p-1 outline-hidden
                  focus:border-once-500"
                {...register('description', { required: true })}
              />

              {errors.description && (
                <span className="text-center text-error">This field is required</span>
              )}

              <div className="flex justify-center gap-2">
                <button
                  className="w-full rounded-md border border-once bg-white p-1 text-once
                    hover:text-thrice"
                  type="button"
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  className="w-full rounded-md bg-once-700/70 p-1 text-white hover:bg-once-700"
                  type="submit"
                >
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
