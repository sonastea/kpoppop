import { useAutoAnimate } from '@formkit/auto-animate/react';
import Avatar from 'components/Avatar';
import { inputClassName, primaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { ChangeEvent, FormEvent, useCallback, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { request } from 'utils/api';
import { listMotion } from 'utils/motion';
import Comment from './Comment';

export const MAX_COMMENT_CHAR_LENGTH = 640;

const UNABLE_TO_COMMENT = 'Unable to post your comment. Please try again.';

/** Why the comment can't be sent, or undefined when it can. */
export const commentError = (text: string) => {
  if (text.trim() === '') return 'Write something first.';
  if (text.length > MAX_COMMENT_CHAR_LENGTH)
    return `Your comment can be at most ${MAX_COMMENT_CHAR_LENGTH} characters.`;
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
  const isBlank = comment.trim() === '';
  const { user, session } = useAuth();
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [animate] = useAutoAnimate<HTMLElement>(listMotion);
  const animatedRef = useCallback((section: HTMLElement | null) => {
    sectionRef.current = section;
    animate(section);
  }, []);

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (isCommenting) return;
    const error = commentError(comment);
    if (error) {
      toast.error(error);
      return;
    }

    setIsCommenting(true);
    try {
      const data = await request('POST', `/meme/comment/${memeId}`, { comment });
      if (data.createdAt) {
        // Unless they're already writing the next one
        if (!boxRef.current || boxRef.current.value === comment) {
          setComment('');
          // It grew with what was written
          if (boxRef.current) boxRef.current.style.height = '';
        }
        setComments((prev) => [data, ...prev]);
        onCountChange?.(1);
      } else {
        toast.error(
          data.statusCode === 429
            ? 'You’re commenting too fast. Please wait a moment.'
            : UNABLE_TO_COMMENT
        );
      }
    } catch {
      toast.error(UNABLE_TO_COMMENT);
    }
    setIsCommenting(false);
  };

  const removeComment = (id: number) => {
    // It's still there while it fades out, and its dialog would give the focus back to its button
    sectionRef.current?.querySelector(`[data-comment="${id}"]`)?.setAttribute('inert', '');
    setComments((prev) => prev.filter((comment) => comment.id !== id));
    onCountChange?.(-1);
    // It has the focus, or its dialog that is closing. When that was closed before the API
    // responded, it can be anywhere.
    const focused = document.activeElement ?? document.body;
    if (focused === document.body || focused.closest(`[data-comment="${id}"], [role="dialog"]`))
      sectionRef.current?.focus({ preventScroll: true });
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'inherit';
    e.target.style.height = `${e.target.scrollHeight}px`;
    setComment(e.target.value);
  };

  return (
    <section
      ref={animatedRef}
      id="comments"
      tabIndex={-1}
      aria-label="Comments"
      className="divide-y outline-none"
    >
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
        <form className="group flex gap-3 p-4" onSubmit={submitComment}>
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
              ref={boxRef}
              className={`${inputClassName} min-h-11 resize-none overflow-hidden`}
              name="comment"
              aria-label="Add comment"
              placeholder="Add comment"
              rows={1}
              value={comment}
              onChange={handleChange}
            />
            {/* Only once somebody is writing, so that the comments get the space */}
            <div
              className={`mt-2 items-center justify-end gap-3 text-sm ${
                comment === '' && !isCommenting ? 'hidden group-focus-within:flex' : 'flex'
              }`}
            >
              <span
                className={
                  comment.length > MAX_COMMENT_CHAR_LENGTH
                    ? 'font-bold text-error'
                    : `text-muted ${isBlank ? 'invisible' : ''}`
                }
              >
                {comment.length}/{MAX_COMMENT_CHAR_LENGTH}
              </span>
              <button
                type="submit"
                className={primaryClassName}
                aria-disabled={isCommenting || isBlank}
              >
                {isCommenting ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </div>
        </form>
      )}

      {comments?.length === 0 && <p className="px-4 py-6 text-muted">No comments yet.</p>}
      {comments?.map((comment) => (
        <Comment
          props={comment}
          memeOwnerId={ownerId}
          isNew={!c.includes(comment)}
          onDelete={() => removeComment(comment.id)}
          key={comment.id}
        />
      ))}
    </section>
  );
};
export default InteractiveComments;
