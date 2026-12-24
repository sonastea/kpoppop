import Avatar from 'components/Avatar';
import { inputClassName, primaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { ChangeEvent, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { request } from 'utils/api';
import Comment from './Comment';

export const MAX_COMMENT_CHAR_LENGTH = 640;

/** Why the comment can't be sent, or undefined when it can. */
export const commentError = (text: string) => {
  if (text.trim() === '') return 'Comment cannot be blank.';
  if (text.length > MAX_COMMENT_CHAR_LENGTH)
    return `Comment exceeds maximum limit of ${MAX_COMMENT_CHAR_LENGTH} characters.`;
};

type InteractiveCommentsProps = {
  memeId: number;
  ownerId: number;
  comments: CommentProps[];
  onCountChange?: (change: number) => void;
};

export interface IUserProps {
  banner?: string;
  createdAt: string;
  displayname?: string;
  id: number;
  photo?: string;
  role: string;
  username: string;
  status: string;
}

export type CommentProps = {
  id: number;
  text: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  user: IUserProps;
};

const InteractiveComments = ({
  memeId,
  ownerId,
  comments: c,
  onCountChange,
}: InteractiveCommentsProps) => {
  const { pathname } = useLocation();
  const [comments, setComments] = useState<CommentProps[]>(c);
  const [isCommenting, setIsCommenting] = useState(false);
  const [comment, setComment] = useState('');
  const { user, session } = useAuth();

  const submitComment = async () => {
    const error = commentError(comment);
    if (error) {
      toast.error(error);
      return;
    }

    setIsCommenting(true);
    try {
      const data = await request('POST', `/meme/comment/${memeId}`, { comment });
      if (data.createdAt) {
        setComment('');
        setComments((prev) => [data, ...prev]);
        onCountChange?.(1);
      } else {
        toast.error('There was an error uploading your comment.');
      }
    } finally {
      setTimeout(() => setIsCommenting(false), 10000);
    }
  };

  const removeComment = (id: number) => {
    setComments((prev) => prev.filter((comment) => comment.id !== id));
    onCountChange?.(-1);
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'inherit';
    e.target.style.height = `${e.target.scrollHeight}px`;
    setComment(e.target.value);
  };

  return (
    <>
      {!user?.username && session !== 'checking' ? (
        <p className="p-4 text-muted">
          <Link
            className="font-semibold text-accent hover:underline"
            to="/login"
            state={{ returnTo: pathname }}
          >
            Log in
          </Link>{' '}
          to leave a comment.
        </p>
      ) : (
        <form className="flex gap-3 p-4">
          {user?.username && (
            <Avatar
              photo={user.photo}
              username={user.username}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full bg-tint object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <textarea
              className={`${inputClassName} min-h-11 resize-none overflow-hidden`}
              name="comment"
              aria-label="Add comment"
              placeholder="Add comment"
              rows={1}
              value={comment}
              onChange={handleChange}
            />
            <div className="mt-2 flex items-center justify-end gap-3 text-sm">
              <span
                className={
                  comment.length > MAX_COMMENT_CHAR_LENGTH
                    ? 'font-bold text-error'
                    : `text-muted ${comment === '' ? 'invisible' : ''}`
                }
              >
                {comment.length}
              </span>
              <button
                type="button"
                className={primaryClassName}
                onClick={submitComment}
                disabled={isCommenting}
              >
                Comment
              </button>
            </div>
          </div>
        </form>
      )}

      {comments?.length === 0 && (
        <p className="px-4 py-12 text-center text-muted">
          <span className="block font-display text-xl text-ink">No comments yet</span>
          {user?.username && 'Be the first to say something.'}
        </p>
      )}
      {comments?.map((comment) => (
        <Comment
          props={comment}
          memeOwnerId={ownerId}
          onDelete={() => removeComment(comment.id)}
          key={comment.id}
        />
      ))}
    </>
  );
};
export default InteractiveComments;
