import { faFlag, faFrown } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import { DAY } from 'Global.d';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import Badges from './Badges';
import ModerationButtons, { useModeration } from './ModerationButtons';
import { UserTooltipProps as UserMenuProps } from './UserTooltip';

const UserMenu = ({ comment }: UserMenuProps) => {
  const { id, username, createdAt } = comment.user;
  const moderation = useModeration(comment.user);
  const { reportingComment } = useReportCommentStore();
  const { reportingUser } = useReportUserStore();

  return (
    <>
      <PopoverMenu label={`More about the comment of ${username}`}>
        {/* What hovering the name shows, which phones and keyboards can't */}
        <div className="mb-1 border-b px-3 pt-2 pb-3">
          <p className="wrap-anywhere">@{username}</p>
          <p className="text-muted">Joined {DAY(createdAt).format('MMM YYYY')}</p>
          <Badges user={{ ...comment.user, status: moderation.status }} />
        </div>
        <MenuItem
          icon={<FontAwesomeIcon icon={faFlag} />}
          onClick={() => reportingComment(comment.id)}
        >
          Report comment
        </MenuItem>
        <MenuItem
          icon={<FontAwesomeIcon icon={faFrown} />}
          onClick={() => reportingUser({ id, username })}
        >
          Report @{username}
        </MenuItem>
        <ModerationButtons moderation={moderation} Item={MenuItem} />
      </PopoverMenu>
      {moderation.dialog}
    </>
  );
};

export default UserMenu;
