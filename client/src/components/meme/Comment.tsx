import UserMenu from 'components/user/UserMenu';
import UserTooltip from 'components/user/UserTooltip';
import { useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import CommentButtons from './CommentButtons';
import CommentModerationButtons from './CommentModerationButtons';
import { commentError, CommentProps, MAX_COMMENT_CHAR_LENGTH } from './InteractiveComments';
import { editComment } from './MemeAPI';

const Comment = (props: { props: CommentProps; memeOwnerId: number; onDelete: () => void }) => {
  const [comment, setComment] = useState<CommentProps>(props.props);
  const [newComment, setNewComment] = useState<string>(props.props.text);
  const [isEditing, setEditing] = useState<boolean>(false);
  const { user } = useAuth();
  const isAuthor = comment.user.id === user?.id;

  const user_bg = ['self-center', 'rounded-md', 'ml-2']
    .concat(
      comment.user.id === props.memeOwnerId && comment.user.role !== 'ADMIN'
        ? ['text-white', 'bg-once-900']
        : [],
      comment.user.role === 'ADMIN' ? ['bg-once-500'] : [],
      comment.user.role === 'MODERATOR' ? ['bg-blue-400'] : []
    )
    .join(' ');

  const handleEditComment = async () => {
    const error = commentError(newComment);
    if (error) {
      toast.error(error);
      return;
    }

    await editComment(newComment, comment.id).then(
      (data: { id: number; text: string; updatedAt: string; edited: boolean }) => {
        if (data.id) {
          setEditing(false);
          setComment((prev) => ({
            ...prev,
            text: data.text,
            updatedAt: data.updatedAt,
            edited: data.edited,
          }));
        }
      }
    );
  };

  return (
    <div className="comment-container p-2">
      <div className="mb-1 flex flex-wrap gap-x-2 font-bold">
        <picture>
          <source
            media="(max-width: 639px)"
            srcSet={
              comment.user.photo
                ? `${comment.user.photo}?tr=w-72`
                : '/images/default_photo_white_200x200.png'
            }
          />
          <img
            className="h-12 w-12 rounded-full"
            src={
              comment.user.photo
                ? `${comment.user.photo}?tr=w-100`
                : '/images/default_photo_white_200x200.png'
            }
            alt={`${comment.user.username} profile`}
          />
        </picture>
        <span className={user_bg}>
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
            Edited{' '}
            {`${new Date(comment.updatedAt).toLocaleTimeString()} ${new Date(
              comment.updatedAt
            ).toLocaleDateString()}`}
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
      {isAuthor && (
        <CommentButtons
          commentId={comment.id}
          isEditing={isEditing}
          onToggleEdit={() => setEditing((editing) => !editing)}
          onDelete={props.onDelete}
        />
      )}
      {!isAuthor && <CommentModerationButtons commentId={comment.id} />}
    </div>
  );
};
export default Comment;
