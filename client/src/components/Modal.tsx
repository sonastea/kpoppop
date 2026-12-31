import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  type DialogPanelProps,
  DialogTitle,
  Transition,
} from '@headlessui/react';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { focusPage, isFocusLost } from 'utils/focus';
import { cardClassName, headingClassName, iconButtonClassName } from './styles';

export type ModalProps = Omit<DialogPanelProps, 'title' | 'children' | 'className'> & {
  open: boolean;
  /** When it should close, so set `open` to false. */
  onClose: () => void;
  /** Once it's out of sight, which is when it can be unmounted. */
  afterClose?: () => void;
  title: ReactNode;
  children: ReactNode;
  /** Comes up from the bottom of phones. For forms, a short question stays in the middle. */
  sheet?: boolean;
  className?: string;
};

/** What every window on top of the page is made of. */
const Modal = ({
  open,
  onClose,
  afterClose,
  title,
  children,
  sheet,
  className = 'max-w-md',
  ...panel
}: ModalProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element>(null);

  // Headless UI does this as well, but it only knows what had the focus since it was downloaded.
  // That's too late for the first window of a guest.
  useLayoutEffect(() => {
    if (open) openerRef.current = document.activeElement;
  }, [open]);

  const [isGone, setGone] = useState(false);
  if (open && isGone) setGone(false);
  useEffect(() => {
    if (!isGone) return;
    // After Headless UI, which gives the focus to something older when what opened it is gone. So
    // `afterClose` can remove that, and move the focus itself.
    queueMicrotask(() => {
      if (isFocusLost() && openerRef.current instanceof HTMLElement)
        openerRef.current.focus({ preventScroll: true });
      if (isFocusLost() && !openerRef.current?.isConnected) focusPage();
      afterClose?.();
    });
  }, [isGone]);

  if (isGone) return null;

  return (
    <Transition appear show={open} afterLeave={() => setGone(true)}>
      <Dialog
        onClose={onClose}
        // Forms don't open the keyboard of a phone right away. Questions focus their first button.
        initialFocus={sheet ? panelRef : undefined}
        className="fixed inset-0 z-100 overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/50 transition-opacity duration-200 ease-out
            data-closed:opacity-0 data-leave:duration-150"
        />
        <div
          className={`relative grid min-h-full justify-items-center
            ${sheet ? 'items-end sm:items-center sm:p-4' : 'items-center p-4'}`}
        >
          <DialogPanel
            {...panel}
            transition
            ref={panelRef}
            tabIndex={-1}
            className={`${cardClassName} relative w-full p-5 outline-hidden
              transition-[translate,scale,opacity] duration-200 ease-out data-leave:duration-150
              motion-reduce:data-closed:opacity-0 sm:p-6 sm:data-closed:opacity-0
              motion-safe:sm:data-closed:scale-95 ${
                sheet
                  ? `max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0
                    max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]
                    max-sm:data-enter:duration-300 max-sm:data-enter:ease-drawer
                    motion-safe:max-sm:data-closed:translate-y-full`
                  : 'max-sm:data-closed:opacity-0 motion-safe:max-sm:data-closed:scale-95'
              } ${className}`}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <DialogTitle className={`${headingClassName} min-w-0 pt-1 wrap-anywhere`}>
                {title}
              </DialogTitle>
              {sheet && (
                <button
                  type="button"
                  aria-label="Close"
                  className={`${iconButtonClassName} -mr-2`}
                  onClick={onClose}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </div>
            {children}
          </DialogPanel>
        </div>
      </Dialog>
    </Transition>
  );
};

export default Modal;
