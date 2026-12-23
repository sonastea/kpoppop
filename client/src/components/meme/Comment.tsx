import Avatar from 'components/Avatar';
import UserMenu from 'components/user/UserMenu';
import UserTooltip from 'components/user/UserTooltip';
import { useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import CommentButtons from './CommentButtons';
import { commentError, CommentProps, MAX_COMMENT_CHAR_LENGTH } from './InteractiveComments';
import { editComment } from './MemeAPI';

const nameBackground = ({ id, role }: CommentProps['user'], memeOwnerId: number) => {
  if (role === 'ADMIN') return 'bg-once-500';
  if (id === memeOwnerId) return 'bg-once-900 text-white';
  return role === 'MODERATOR' ? 'bg-blue-400' : '';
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

  const updatedAt = new Date(comment.updatedAt);

  return (
    <div className="comment-container p-2">
      <div className="mb-1 flex flex-wrap gap-x-2 font-bold">
        <Avatar photo={comment.user.photo} alt={`${comment.user.username} profile`} />
        <span
          className={`ml-2 self-center rounded-md ${nameBackground( comment.user, props.memeOwnerId
            )}`}
        >
          <UserTooltip comment={comment} />
        </span>
        <span className="ml-auto">
          <UserMenu comment={comment} />
        </span>
      </div>
      <div className={`${isEditing ? 'hidden' : ''} text-sm break-words text-slate-800 sm:text-lg`}>
        <p className="whitespace-pre-wrap">{comment.text}</p>
        {comment.edited && (
          <p className="text-right text-xs text-gray-400/90">
            Edited {updatedAt.toLocaleTimeString()} {updatedAt.toLocaleDateString()}
          </p>
        )}
      </div>
      <div
        aria-label="edit-comment-input"
        className={`${isEditing ? '' : 'hidden'} h-60 rounded-md bg-gray-200/60 text-xs break-words
          text-slate-800 sm:text-lg`}
      >
        <div className="flex h-full rounded-md text-center">
          <textarea
            className="h-full w-full resize-none rounded-md border bg-gray-200/60 p-2
              focus:border-once focus:outline-hidden"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
          />
          <div className="flex flex-col place-content-between">
            <p
              className={`${newComment.length > MAX_COMMENT_CHAR_LENGTH ? 'text-red-500' : ''} m-1`}
            >
              {newComment.length}
            </p>
            <button
              type="button"
              className="m-1 h-min self-end rounded-md bg-once p-1"
              onClick={handleEditComment}
            >
              Save
            </button>
          </div>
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
