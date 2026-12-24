import {
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useTransitionStyles,
} from '@floating-ui/react';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ReactNode, useState } from 'react';

export type MenuItemProps = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  className?: string;
  children: ReactNode;
};

export const MenuItem = ({ label, icon, onClick, className, children }: MenuItemProps) => (
  <button
    type="button"
    className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left
      hover:bg-raised focus-visible:outline-offset-[-1.5px] ${className ?? ''}`}
    aria-label={label}
    onClick={onClick}
  >
    <span className="w-5 shrink-0 text-center">{icon}</span>
    <span className="wrap-anywhere">{children}</span>
  </button>
);

type PopoverMenuProps = { label: string; children: ReactNode; closeOnSelect?: boolean };

const PopoverMenu = ({ label, children, closeOnSelect }: PopoverMenuProps) => {
  const [open, setOpen] = useState(false);
  const { context, refs, floatingStyles } = useFloating({
    open,
    placement: 'bottom-end',
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: { top: 68 } }), shift({ padding: 8 })],
  });
  const { isMounted, styles } = useTransitionStyles(context, {
    duration: { open: 75, close: 150 },
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context),
  ]);

  return (
    <div>
      <button
        type="button"
        className="grid size-10 place-items-center rounded-full text-muted hover:bg-raised
          hover:text-ink aria-expanded:bg-raised aria-expanded:text-ink"
        ref={refs.setReference}
        aria-label={label}
        aria-expanded={open}
        {...getReferenceProps()}
      >
        <FontAwesomeIcon icon={faEllipsis} />
      </button>
      {isMounted && (
        <div
          className="z-5 w-max max-w-[min(20rem,95vw)]"
          ref={refs.setFloating}
          style={floatingStyles}
          inert={!open}
          {...getFloatingProps({
            onClick: closeOnSelect ? () => setOpen(false) : undefined,
          })}
        >
          <div
            style={styles}
            className="min-w-40 rounded-xl border bg-card p-1 text-sm font-medium shadow-lg
              shadow-black/15"
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
};

export default PopoverMenu;
