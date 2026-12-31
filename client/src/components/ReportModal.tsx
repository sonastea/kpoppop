import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import Modal from './Modal';
import { inputClassName, primaryClassName, secondaryClassName } from './styles';

type ReportModalProps = {
  /** What is being reported, e.g. "comment". */
  subject: string;
  send: (description: string) => Promise<{ statusCode?: number; message?: string }>;
  onClose: () => void;
  /** Milliseconds after the report was sent. Stays open when left out. */
  closeAfter?: number;
};

const FAILED = 'Your report wasn’t sent. Please try again.';

/** Mount this for as long as something is being reported, with a `key` for what that is. */
const ReportModal = ({ subject, send, onClose, closeAfter }: ReportModalProps) => {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<'writing' | 'sending' | 'sent'>('writing');
  const [message, setMessage] = useState('');
  /** Not while it fades out either. */
  const isOpen = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const askToLogIn = useLoginPrompt((state) => state.ask);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<{ description: string }>();
  const close = () => {
    isOpen.current = false;
    setOpen(false);
  };

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      clearTimeout(closeTimer.current);
    };
  }, []);

  const submit = handleSubmit(async ({ description }) => {
    if (status !== 'writing') return;
    setStatus('sending');
    const response = await send(description).catch(() => undefined);
    // The modal can be closed while the report is being sent
    if (!isOpen.current) return;

    if (response?.statusCode === 403) {
      onClose();
      askToLogIn({ title: `Log in to report this ${subject}` });
    } else if (response?.message && !response.statusCode) {
      setMessage(response.message);
      setStatus('sent');
      if (closeAfter) closeTimer.current = setTimeout(close, closeAfter);
    } else {
      // Keeps what was written
      setError('description', { type: 'manual', message: FAILED });
      setStatus('writing');
    }
  });

  return (
    <Modal
      sheet
      open={open}
      onClose={close}
      afterClose={onClose}
      title={`Report ${subject}`}
      className="max-w-lg"
    >
      {/* Always here, because screen readers only read what changes in it */}
      <div role="status">
        {status === 'sent' && (
          <div className="animate-appear">
            <p className="font-bold">{message}</p>
            <p className="mt-1 text-muted">Thanks for letting us know.</p>
          </div>
        )}
      </div>

      {status === 'sent' ? (
        <div className="mt-5 flex justify-end">
          <button autoFocus className={primaryClassName} type="button" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <label className="mb-1 block font-semibold" htmlFor="report-description">
            What’s wrong?
          </label>
          <textarea
            id="report-description"
            className={`${inputClassName} min-h-28`}
            aria-invalid={!!errors.description}
            aria-describedby="report-error"
            // What is written after it was sent would be lost
            readOnly={status === 'sending'}
            {...register('description', { required: 'Describe what is wrong first.' })}
          />
          <p id="report-error" role="alert" className="mt-1 text-sm text-error">
            {errors.description?.message}
          </p>

          <div className="mt-4 flex justify-end gap-2">
            <button className={secondaryClassName} type="button" onClick={close}>
              Cancel
            </button>
            <button className={primaryClassName} type="submit" aria-disabled={status === 'sending'}>
              {status === 'sending' && <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />}
              {status === 'sending' ? 'Sending…' : 'Send report'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default ReportModal;
