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
    <span className="whitespace-nowrap text-black hover:text-red-500">{children}</span>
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
        className={`px-1 hover:cursor-pointer hover:underline hover:decoration-black
          hover:decoration-solid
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
            className="w-fit rounded-md border border-slate-300 bg-gray-200 shadow-md"
            {...getFloatingProps()}
          >
            <div className="w-[75vw] divide-y divide-slate-300 md:w-[35vw]">
              <div className="flex flex-wrap gap-2 p-2">
                <a href={photo}>
                  <Avatar
                    photo={photo}
                    alt={`${username} profile pic`}
                    className="h-16 w-16 rounded-full"
                  />
                </a>
                <div className="grid grow content-between">
                  <Badges user={{ ...comment.user, status: moderation.status }} />
                  <div className="flex flex-wrap justify-between text-xs">
                    <a className="text-once-900 hover:underline" href={`/user/${username}`}>
                      {username}
                    </a>
                    <span className="text-black">{new Date(createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap justify-evenly p-1">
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
              className="fill-gray-200 [&>path:first-of-type]:stroke-slate-300
                [&>path:last-of-type]:stroke-gray-200"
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
