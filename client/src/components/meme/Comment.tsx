import Avatar from 'components/Avatar';
import { inputClassName, primaryClassName, secondaryClassName } from 'components/styles';
import UserMenu from 'components/user/UserMenu';
import UserTooltip from 'components/user/UserTooltip';
import { useAuth } from 'contexts/AuthContext';
import { DAY } from 'Global.d';
import { memo, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { isFocusLost } from 'utils/focus';
import { shortDate } from 'utils/format';
import CommentButtons from './CommentButtons';
import { commentError, MAX_COMMENT_CHAR_LENGTH } from './CommentComposer';
import type { CommentProps } from './InteractiveComments';
import { editComment } from './MemeAPI';

const ROLES: Record<string, string | undefined> = { ADMIN: 'Admin', MODERATOR: 'Mod' };

type CommentComponentProps = {
  props: CommentProps;
  memeOwnerId: number;
  /** Whether it was just posted. */
  isNew?: boolean;
  onDelete: (id: number) => void;
};

// Memoized so that loading or adding some doesn't render the ones that are there already
const Comment = memo((props: CommentComponentProps) => {
  const [comment, setComment] = useState<CommentProps>(props.props);
  const [newComment, setNewComment] = useState(comment.text);
  const [isEditing, setEditing] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const { user } = useAuth();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  const wasEditing = useRef(false);
  const isAuthor = comment.user.id === props.memeOwnerId;
  const labels = [isAuthor && 'Author', ROLES[comment.user.role]].filter(Boolean).join(' · ');

  useEffect(() => {
    if (isEditing) editorRef.current?.focus();
    // Its button isn't there while editing. They can be somewhere else once it's saved.
    else if (
      wasEditing.current &&
      (isFocusLost() || editorRef.current?.parentElement?.contains(document.activeElement))
    )
      editButtonRef.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  const cancel = () => {
    if (isSaving) return;
    setNewComment(comment.text);
    setEditing(false);
  };

  const handleEditComment = async () => {
    if (isSaving) return;
    const error = commentError(newComment);
    if (error) {
      toast.error(error);
      return;
    }

    setSaving(true);
    try {
      const { id, text, updatedAt, edited } = await editComment(newComment, comment.id);
      if (!id) throw new Error();
      setEditing(false);
      setComment((prev) => ({ ...prev, text, updatedAt, edited }));
    } catch {
      toast.error('Unable to save your comment. Please try again.');
    }
    setSaving(false);
  };

  return (
    <div
      // Once the ones below it are out of the way
      className={`comment-container p-4 -outline-offset-2 ${
        props.isNew ? 'animate-fade motion-safe:[animation-delay:80ms]' : ''
      }`}
      data-comment={comment.id}
      role="group"
      aria-label={`Comment by ${comment.user.displayname || comment.user.username}`}
      // Gets the focus when it's the first one that was loaded
      tabIndex={-1}
    >
      <div className="mb-1 flex items-center gap-3 font-bold">
        <Avatar
          photo={comment.user.photo}
          username={comment.user.username}
          alt={`${comment.user.username} profile`}
          className="h-10 w-10 rounded-full bg-tint object-cover"
        />
        <span className="min-w-0">
          <UserTooltip comment={comment} />
        </span>
        {labels && <span className="-ml-1 shrink-0 text-xs text-accent">{labels}</span>}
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
      <div className={`${isEditing ? 'hidden' : ''} pl-13 wrap-anywhere`}>
        <p className="whitespace-pre-wrap">{comment.text}</p>
        {comment.edited && (
          <p className="mt-1 text-xs text-muted">Edited {shortDate(comment.updatedAt)}</p>
        )}
      </div>
      <div
        role="group"
        aria-label="Edit comment"
        className={isEditing ? 'animate-fade pl-13' : 'hidden'}
      >
        <textarea
          ref={editorRef}
          className={`${inputClassName} field-sizing-content max-h-60 min-h-11 resize-none`}
          onKeyDown={(e) => {
            // Escape also closes the suggestions while writing Korean or Japanese
            if (e.key === 'Escape' && !e.nativeEvent.isComposing) cancel();
          }}
          aria-label="Your comment"
          readOnly={isSaving}
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
        />
        <div className="mt-2 flex items-center justify-end gap-3 text-sm">
          <p
            className={
              newComment.length > MAX_COMMENT_CHAR_LENGTH ? 'font-bold text-error' : 'text-muted'
            }
          >
            {newComment.length}/{MAX_COMMENT_CHAR_LENGTH}
          </p>
          <button
            type="button"
            className={secondaryClassName}
            aria-disabled={isSaving}
            onClick={cancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={primaryClassName}
            aria-disabled={isSaving || newComment.trim() === ''}
            onClick={handleEditComment}
          >
            {isSaving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
      {!isEditing && (
        <CommentButtons
          commentId={comment.id}
          isAuthor={comment.user.id === user?.id}
          editButtonRef={editButtonRef}
          onEdit={() => setEditing(true)}
          onDelete={() => props.onDelete(comment.id)}
        />
      )}
    </div>
  );
});

export default Comment;
