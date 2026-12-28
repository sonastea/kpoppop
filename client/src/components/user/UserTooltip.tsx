import {
  autoUpdate,
  flip,
  offset,
  safePolygon,
  shift,
  useDismiss,
  useFloating,
  useHover,
  useInteractions,
  useTransitionStyles,
} from '@floating-ui/react';
import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import { CommentProps } from 'components/meme/InteractiveComments';
import { MenuItemProps } from 'components/PopoverMenu';
import useReportCommentStore from 'hooks/useReportComment';
import { DAY } from 'Global.d';
import { useState } from 'react';
import { popoverTransition } from 'utils/motion';
import Badges from './Badges';
import ModerationButtons, { useModeration } from './ModerationButtons';

export interface UserTooltipProps {
  comment: CommentProps;
}

const TooltipItem = ({ icon, onClick, className, children }: MenuItemProps) => (
  <button
    type="button"
    className={`flex min-h-10 items-center gap-2 rounded-photocard px-3 text-sm font-medium
      whitespace-nowrap hover:bg-raised active:bg-line ${className ?? ''}`}
    onClick={onClick}
  >
    {icon}
    {children}
  </button>
);

const UserTooltip = ({ comment }: UserTooltipProps) => {
  const { username, displayname, photo, createdAt } = comment.user;
  const [open, setOpen] = useState(false);
  const moderation = useModeration(comment.user);
  const { reportingComment } = useReportCommentStore();

  const { context, floatingStyles, refs } = useFloating({
    placement: 'bottom-start',
    open,
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: { top: 68 } }), shift({ padding: 8 })],
  });
  const { isMounted, styles } = useTransitionStyles(context, popoverTransition);
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useDismiss(context),
    // Everything in here is in the menu of the comment too, for whoever can't hover
    useHover(context, { delay: { open: 300 }, handleClose: safePolygon(), mouseOnly: true }),
  ]);
  /** Lets a dialog that was opened here give the focus back to the name. */
  const close = () => {
    (refs.domReference.current as HTMLElement | null)?.focus({ preventScroll: true });
    setOpen(false);
  };

  return (
    <div>
      {/* Loads the page, so that browsers can go back to the post exactly as it was */}
      <a
        className={`block max-w-full truncate hover:underline
          ${moderation.status === 'BANNED' ? 'line-through' : ''}`}
        href={`/user/${username}`}
        ref={refs.setReference}
        {...getReferenceProps()}
      >
        {displayname || username}
      </a>
      {isMounted && (
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          className="z-5 w-max max-w-[min(20rem,95vw)]"
          {...getFloatingProps({ onClick: close })}
        >
          <div
            style={styles}
            className="min-w-64 divide-y rounded-photocard border bg-card font-normal shadow-lg
              shadow-black/15"
          >
            <div className="flex items-center gap-3 p-4">
              <Avatar
                photo={photo}
                username={username}
                alt=""
                className="h-14 w-14 shrink-0 rounded-full bg-tint object-cover"
              />
              <div className="min-w-0">
                <a
                  className="block truncate text-base font-bold hover:underline"
                  href={`/user/${username}`}
                >
                  @{username}
                </a>
                <p className="text-sm text-muted">Joined {DAY(createdAt).format('MMM YYYY')}</p>
                <Badges user={{ ...comment.user, status: moderation.status }} />
              </div>
            </div>
            <div className="flex flex-wrap p-1">
              <TooltipItem
                icon={<FontAwesomeIcon icon={faFlag} />}
                onClick={() => reportingComment(comment.id)}
              >
                Report comment
              </TooltipItem>
              <ModerationButtons moderation={moderation} Item={TooltipItem} />
            </div>
          </div>
        </div>
      )}
      {moderation.dialog}
    </div>
  );
};

export default UserTooltip;
