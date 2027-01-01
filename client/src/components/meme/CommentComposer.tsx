import Avatar from 'components/Avatar';
import { inputClassName, primaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { request } from 'utils/api';
import type { CommentProps } from './InteractiveComments';

export const MAX_COMMENT_CHAR_LENGTH = 640;

const UNABLE_TO_COMMENT = 'Unable to post your comment. Please try again.';

/** Why the comment can't be sent, or undefined when it can. */
export const commentError = (text: string) => {
  if (text.trim() === '') return 'Write something first.';
  if (text.length > MAX_COMMENT_CHAR_LENGTH)
    return `Your comment can be at most ${MAX_COMMENT_CHAR_LENGTH} characters.`;
};

type CommentComposerProps = { memeId: number; onPosted: (comment: CommentProps) => void };

/** Apart from the comments, so that writing one doesn't render all of them on every key. */
const CommentComposer = ({ memeId, onPosted }: CommentComposerProps) => {
  const { user } = useAuth();
  const [isCommenting, setIsCommenting] = useState(false);
  const [comment, setComment] = useState('');
  const isBlank = comment.trim() === '';
  const boxRef = useRef<HTMLTextAreaElement>(null);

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
        onPosted(data);
        toast.success('Your comment is posted.');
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

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'inherit';
    e.target.style.height = `${e.target.scrollHeight}px`;
    setComment(e.target.value);
  };

  return (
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
        {/* Only once somebody is writing, so that the comments get the space. `invisible` keeps the
            keyboard out of it while it's closed. */}
        <div
          className={`-mx-1 grid transition-[grid-template-rows,opacity,visibility] duration-200
            ease-out motion-reduce:transition-[opacity] ${
              comment === '' && !isCommenting
                ? `invisible grid-rows-[0fr] opacity-0 group-focus-within:visible
                  group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100`
                : 'grid-rows-[1fr]'
            }`}
        >
          <div className="min-h-0 overflow-hidden">
            {/* With space for the outline of the button, which would be cut off */}
            <div className="flex items-center justify-end gap-3 px-1 pt-2 pb-1 text-sm">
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
        </div>
      </div>
    </form>
  );
};

export default CommentComposer;
