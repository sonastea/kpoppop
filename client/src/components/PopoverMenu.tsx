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
  <div
    className={`grid auto-cols-max grid-flow-col gap-x-2 p-2 py-1 outline-slate-800
      hover:bg-gray-200/75 focus-visible:outline-offset-[-1.5px] ${className ?? ''}`}
    role="button"
    aria-label={label}
    onClick={onClick}
    onKeyDown={(e) => {
      if (e.code === 'Space') onClick();
    }}
    tabIndex={0}
  >
    <span>{icon}</span>
    <span className="whitespace-nowrap">{children}</span>
  </div>
);

/** An ellipsis button that opens a menu on top of itself. */
const PopoverMenu = ({ label, children }: { label: string; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const { context, refs, floatingStyles } = useFloating({
    open,
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(({ rects }) => -rects.reference.height / 2 - rects.floating.height / 2),
      flip(),
      shift({ padding: 4 }),
    ],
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
        className="group rounded-full outline-hidden"
        ref={refs.setReference}
        aria-label={label}
        {...getReferenceProps()}
      >
        <FontAwesomeIcon
          className="rounded-full p-1 group-hover:bg-slate-200 group-focus-visible:bg-slate-200
            group-focus-visible:outline"
          icon={faEllipsis}
        />
      </button>
      {isMounted && (
        <div style={styles}>
          <div
            className="z-100"
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
          >
            <div
              className="overflow-hidden rounded-md border border-gray-200 bg-white text-sm
                shadow-xs"
            >
              {children}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PopoverMenu;
