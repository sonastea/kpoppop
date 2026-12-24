import {
  FloatingArrow,
  arrow,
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
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Badges from './Badges';
import ModerationButtons, { useModeration } from './ModerationButtons';

export interface UserTooltipProps {
  comment: CommentProps;
}

const TooltipItem = ({ label, icon, onClick, children }: MenuItemProps) => (
  <div className="mx-2 flex flex-wrap space-x-1" role="button" aria-label={label} onClick={onClick}>
    <span>{icon}</span>
    <span className="whitespace-nowrap hover:text-error">{children}</span>
  </div>
);

const UserTooltip = ({ comment }: UserTooltipProps) => {
  const { username, displayname, photo, createdAt } = comment.user;
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const moderation = useModeration(comment.user);
  const { reportingComment } = useReportCommentStore();
  const arrowRef = useRef(null);

  const { context, floatingStyles, refs } = useFloating({
    placement: 'top-end',
    open,
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [offset(2), flip(), shift(), arrow({ element: arrowRef })],
  });
  const { isMounted, styles } = useTransitionStyles(context, {
    duration: { open: 75, close: 150 },
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useDismiss(context),
    useHover(context, { delay: { open: 300 }, handleClose: safePolygon() }),
  ]);

  return (
    <div>
      <button
        className={`max-w-full truncate hover:underline
          ${moderation.status === 'BANNED' ? 'line-through decoration-ponce-500' : ''}`}
        onClick={() => navigate(`/user/${username}`)}
        ref={refs.setReference}
        {...getReferenceProps()}
      >
        {displayname || username}
      </button>
      {isMounted && (
        <div style={styles}>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className="w-fit rounded-xl border bg-card font-normal shadow-lg shadow-black/15"
            {...getFloatingProps()}
          >
            <div className="w-[75vw] max-w-sm divide-y">
              <div className="flex flex-wrap gap-2 p-3">
                <a href={photo}>
                  <Avatar
                    photo={photo}
                    username={username}
                    alt={`${username} profile pic`}
                    className="h-16 w-16 rounded-full bg-tint object-cover"
                  />
                </a>
                <div className="grid grow content-between">
                  <Badges user={{ ...comment.user, status: moderation.status }} />
                  <div className="flex flex-wrap justify-between text-xs">
                    <a className="text-accent hover:underline" href={`/user/${username}`}>
                      {username}
                    </a>
                    <span className="text-muted">{new Date(createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap justify-evenly p-2 text-sm">
                <TooltipItem
                  label="report-user"
                  icon={<FontAwesomeIcon className="text-red-500" icon={faFlag} />}
                  onClick={() => reportingComment(comment.id)}
                >
                  Report
                </TooltipItem>
                <ModerationButtons moderation={moderation} Item={TooltipItem} />
              </div>
            </div>
            <FloatingArrow
              className="fill-card [&>path:first-of-type]:stroke-line
                [&>path:last-of-type]:stroke-card"
              context={context}
              ref={arrowRef}
              strokeWidth={1}
              style={{ transform: 'translateY(-1px)' }}
              tipRadius={2}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default UserTooltip;
