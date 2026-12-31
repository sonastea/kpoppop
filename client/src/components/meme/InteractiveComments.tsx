import { useAutoAnimate } from '@formkit/auto-animate/react';
import { secondaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import useOlder from 'hooks/useOlder';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { listMotion } from 'utils/motion';
import Comment from './Comment';
import CommentComposer from './CommentComposer';
import { fetchOlderComments } from './MemeAPI';

type InteractiveCommentsProps = {
  memeId: number;
  ownerId: number;
  /** The newest ones. */
  comments: CommentProps[];
  /** How many there are, also the ones that aren't loaded. */
  total: number;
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
  comments: newest,
  total,
  onCountChange,
}: InteractiveCommentsProps) => {
  const { pathname } = useLocation();
  const [comments, setComments] = useState(newest);
  /** The ones that were just posted here. */
  const posted = useRef(new Set<number>());
  const { user, session } = useAuth();
  const sectionRef = useRef<HTMLElement>(null);
  const [animate] = useAutoAnimate<HTMLElement>(listMotion);
  const animatedRef = useCallback((section: HTMLElement | null) => {
    sectionRef.current = section;
    animate(section);
  }, []);

  const moreRef = useRef<HTMLButtonElement>(null);
  /** The first comment of those that somebody just asked for. */
  const continueAt = useRef<number>(undefined);
  const { hasMore, status, loadMore } = useOlder({
    first: newest,
    total,
    fetchBefore: (id) => fetchOlderComments(memeId, id),
    onLoaded: (older) => {
      if (document.activeElement === moreRef.current) continueAt.current = older[0].id;
      setComments((prev) => [...prev, ...older]);
    },
  });
  const hadMore = useRef(hasMore);

  useEffect(() => {
    // The button for more is below them now. They're where it was, so nothing has to scroll.
    if (continueAt.current)
      sectionRef.current
        ?.querySelector<HTMLElement>(`[data-comment="${continueAt.current}"]`)
        ?.focus({ preventScroll: true });
    continueAt.current = undefined;
  }, [comments]);

  useEffect(() => {
    // The button for more is gone now, and the focus with it
    if (hadMore.current && !hasMore && document.activeElement === document.body)
      sectionRef.current?.focus({ preventScroll: true });
    hadMore.current = hasMore;
  }, [hasMore]);

  const addComment = (comment: CommentProps) => {
    posted.current.add(comment.id);
    setComments((prev) => [comment, ...prev]);
    onCountChange?.(1);
  };

  const removeComment = useCallback(
    (id: number) => {
      // It's still there while it fades out, and its dialog would give the focus back to its button
      sectionRef.current?.querySelector(`[data-comment="${id}"]`)?.setAttribute('inert', '');
      setComments((prev) => prev.filter((comment) => comment.id !== id));
      onCountChange?.(-1);
      // It has the focus, or its dialog that is closing. When that was closed before the API
      // responded, it can be anywhere.
      const focused = document.activeElement ?? document.body;
      if (focused === document.body || focused.closest(`[data-comment="${id}"], [role="dialog"]`))
        sectionRef.current?.focus({ preventScroll: true });
    },
    [onCountChange]
  );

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
        <CommentComposer memeId={memeId} onPosted={addComment} />
      )}

      {comments.length === 0 && !hasMore && (
        <p className="px-4 py-6 text-muted">No comments yet.</p>
      )}
      {comments.map((comment) => (
        <Comment
          props={comment}
          memeOwnerId={ownerId}
          isNew={posted.current.has(comment.id)}
          onDelete={removeComment}
          key={comment.id}
        />
      ))}
      {hasMore && (
        <div className="p-4 text-center">
          <p role="alert" className="text-sm text-muted not-empty:mb-3">
            {status === 'failed' && 'More comments won’t load.'}
          </p>
          <button
            ref={moreRef}
            type="button"
            className={secondaryClassName}
            aria-disabled={status === 'loading'}
            onClick={loadMore}
          >
            {status === 'loading'
              ? 'Loading…'
              : status === 'failed'
                ? 'Try again'
                : 'Show more comments'}
          </button>
        </div>
      )}
    </section>
  );
};

export default InteractiveComments;
