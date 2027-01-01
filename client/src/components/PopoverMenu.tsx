import {
  autoUpdate,
  flip,
  offset,
  type Placement,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useTransitionStyles,
} from '@floating-ui/react';
import { FocusEvent, ReactNode, useState } from 'react';
import { popoverTransition } from 'utils/motion';
import Icon from './Icon';
import { IconDots } from './icons';
import { iconButtonClassName, menuItemClassName } from './styles';

export type MenuItemProps = {
  icon: ReactNode;
  onClick: () => void;
  className?: string;
  children: ReactNode;
};

export const MenuItem = ({ icon, onClick, className, children }: MenuItemProps) => (
  <button
    type="button"
    className={`${menuItemClassName} w-full gap-2.5 py-2 text-left hover:bg-raised
      focus-visible:outline-offset-[-1.5px] active:bg-line ${className ?? ''}`}
    onClick={onClick}
  >
    <span className="grid w-5 shrink-0 place-items-center text-base">{icon}</span>
    <span className="wrap-anywhere">{children}</span>
  </button>
);

type PopoverMenuProps = {
  /** What the button is called, when that isn't what is in it. */
  label?: string;
  /** Three dots when left out, which turn while it's open. */
  button?: ReactNode;
  buttonClassName?: string;
  placement?: Placement;
  /** For what isn't a list of things to do, after which it closes. */
  staysOpen?: boolean;
  children: ReactNode;
};

const PopoverMenu = (props: PopoverMenuProps) => {
  const { label, button, buttonClassName, placement = 'bottom-end', staysOpen, children } = props;
  const [open, setOpen] = useState(false);
  /** Before it closes, so that a dialog can give the focus back to the button too. */
  const close = () => {
    if (refs.floating.current?.contains(document.activeElement))
      (refs.domReference.current as HTMLElement | null)?.focus();
    setOpen(false);
  };
  const { context, refs, floatingStyles } = useFloating({
    open,
    placement,
    onOpenChange: (open) => (open ? setOpen(true) : close()),
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: { top: 68 } }), shift({ padding: 8 })],
  });
  const { isMounted, styles } = useTransitionStyles(context, popoverTransition);
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context),
  ]);

  /** Tabbing out of it. Without a `relatedTarget` it's a click, or another window. */
  const closeWhenLeft = (e: FocusEvent) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  };

  return (
    <div onBlur={closeWhenLeft}>
      <button
        type="button"
        className={
          buttonClassName ??
          `${iconButtonClassName} text-muted hover:text-ink aria-expanded:bg-raised
          aria-expanded:text-ink`
        }
        ref={refs.setReference}
        aria-label={label}
        title={label}
        aria-expanded={open}
        {...getReferenceProps()}
      >
        {button ?? <Icon className={open ? 'motion-safe:rotate-90' : ''} icon={IconDots} />}
      </button>
      {isMounted && (
        <div
          className="z-5 w-max max-w-[min(20rem,95vw)]"
          ref={refs.setFloating}
          style={floatingStyles}
          inert={!open}
          {...getFloatingProps(staysOpen ? {} : { onClick: close })}
        >
          <div
            style={styles}
            className="min-w-40 rounded-photocard border bg-card p-1 text-sm font-medium shadow-lg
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
