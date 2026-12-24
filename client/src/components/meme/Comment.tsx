import Avatar from 'components/Avatar';
import { inputClassName, primaryClassName } from 'components/styles';
import UserMenu from 'components/user/UserMenu';
import UserTooltip from 'components/user/UserTooltip';
import { useAuth } from 'contexts/AuthContext';
import { DAY } from 'Global.d';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { shortDate } from 'utils/format';
import CommentButtons from './CommentButtons';
import { commentError, CommentProps, MAX_COMMENT_CHAR_LENGTH } from './InteractiveComments';
import { editComment } from './MemeAPI';

const nameBackground = ({ id, role }: CommentProps['user'], memeOwnerId: number) => {
  if (role === 'ADMIN') return 'bg-primary px-1.5 text-on-primary';
  if (id === memeOwnerId) return 'bg-tint px-1.5 text-accent';
  return role === 'MODERATOR' ? 'bg-sky-300 px-1.5 text-sky-950' : '';
};

const Comment = (props: { props: CommentProps; memeOwnerId: number; onDelete: () => void }) => {
  const [comment, setComment] = useState<CommentProps>(props.props);
  const [newComment, setNewComment] = useState(comment.text);
  const [isEditing, setEditing] = useState(false);
  const { user } = useAuth();

  const handleEditComment = async () => {
    const error = commentError(newComment);
    if (error) {
      toast.error(error);
      return;
    }

    const { id, text, updatedAt, edited } = await editComment(newComment, comment.id);
    if (id) {
      setEditing(false);
      setComment((prev) => ({ ...prev, text, updatedAt, edited }));
    }
  };

  return (
    <div className="comment-container p-4">
      <div className="mb-2 flex items-center gap-3 font-bold">
        <Avatar
          photo={comment.user.photo}
          username={comment.user.username}
          alt={`${comment.user.username} profile`}
          className="h-10 w-10 rounded-full bg-tint object-cover"
        />
        <span className={`min-w-0 rounded-md ${nameBackground(comment.user, props.memeOwnerId)}`}>
          <UserTooltip comment={comment} />
        </span>
        <time
          className="-ml-1 shrink-0 text-sm font-normal text-muted"
          dateTime={comment.createdAt}
          title={DAY(comment.createdAt).format('MMM D, YYYY · h:mm A')}
        >
          {DAY(comment.createdAt).fromNow()}
        </time>
        <span className="ml-auto">
          <UserMenu comment={comment} />
        </span>
      </div>
      <div className={`${isEditing ? 'hidden' : ''} wrap-anywhere`}>
        <p className="whitespace-pre-wrap">{comment.text}</p>
        {comment.edited && (
          <p className="mt-1 text-xs text-muted">Edited {shortDate(comment.updatedAt)}</p>
        )}
      </div>
      <div aria-label="edit-comment-input" className={isEditing ? '' : 'hidden'}>
        <textarea
          className={`${inputClassName} h-40 resize-none`}
          aria-label="Your comment"
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
        />
        <div className="mt-2 flex items-center justify-end gap-3 text-sm">
          <p
            className={
              newComment.length > MAX_COMMENT_CHAR_LENGTH ? 'font-bold text-error' : 'text-muted'
            }
          >
            {newComment.length}
          </p>
          <button type="button" className={primaryClassName} onClick={handleEditComment}>
            Save
          </button>
        </div>
      </div>
      <CommentButtons
        commentId={comment.id}
        isAuthor={comment.user.id === user?.id}
        isEditing={isEditing}
        onToggleEdit={() => setEditing((editing) => !editing)}
        onDelete={props.onDelete}
      />
    </div>
  );
};

export default Comment;
