import { faFlag, faFrown } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import ModerationButtons, { useModeration } from './ModerationButtons';
import { UserTooltipProps as UserMenuProps } from './UserTooltip';

const UserMenu = ({ comment }: UserMenuProps) => {
  const { id, username } = comment.user;
  const moderation = useModeration(comment.user);
  const { reportingComment } = useReportCommentStore();
  const { reportingUser } = useReportUserStore();

  return (
    <PopoverMenu label="User menu">
      <MenuItem
        label="report-comment"
        icon={<FontAwesomeIcon className="text-red-500" icon={faFlag} flip="horizontal" />}
        onClick={() => reportingComment(comment.id)}
      >
        Report comment
      </MenuItem>
      <MenuItem
        label="report-user"
        icon={<FontAwesomeIcon className="text-red-500" icon={faFrown} />}
        onClick={() => reportingUser({ id, username })}
      >
        Report @{username}
      </MenuItem>
      <ModerationButtons moderation={moderation} Item={MenuItem} />
    </PopoverMenu>
  );
};

export default UserMenu;
