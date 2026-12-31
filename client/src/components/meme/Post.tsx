import Notice from 'components/Notice';
import { headingClassName, primaryClassName, secondaryClassName } from 'components/styles';
import { useModerationChanges } from 'components/user/ModerationButtons';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import useTitle from 'hooks/useTitle';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { focusPage, isFocusLost } from 'utils/focus';
import { isValidId, mediaRatio, rememberRatio } from 'utils/meme';
import type { MemeAction } from './ConfirmationDialog';
import { rememberLikes } from './hooks/useLikes';
import InteractiveButtons from './InteractiveButtons';
import InteractiveComments, { type CommentProps } from './InteractiveComments';
import { fetchMeme } from './MemeAPI';
import MemeHeader from './MemeHeader';
import MemeLazyImage from './MemeLazyImage';

const ReportCommentModal = lazy(() => import('components/user/ReportCommentModal'));
const ReportUserModal = lazy(() => import('components/user/ReportUserModal'));

type PostProps = {
  author: {
    id: number;
    username: string;
    photo?: string | null;
  };
  id: number;
  title: string;
  url: string;
  createdAt: string;
  likes: { id: number }[];
  _count: {
    comments: number;
    likes: number;
  };
  comments: CommentProps[];
};

// The media and what is said about it are apart, because either one can be a lot higher
const layoutClassName =
  'w-full md:border-r lg:grid lg:min-h-screen-mobile lg:grid-cols-[minmax(0,1fr)_23rem] ' +
  'lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]';
const mediaClassName =
  'grid place-items-center p-4 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:p-6';
const threadClassName = 'min-w-0 lg:min-h-screen-mobile lg:border-l';

const PostSkeleton = () => (
  <div className={layoutClassName} role="status" aria-label="Loading">
    <div className={mediaClassName}>
      <div className="h-80 w-full animate-pulse rounded-photocard bg-skeleton lg:h-120" />
    </div>
    <div className={`${threadClassName} animate-pulse p-4`}>
      <div className="flex h-10 items-center gap-3">
        <div className="size-10 rounded-full bg-skeleton" />
        <div className="h-4 w-1/3 rounded-full bg-skeleton" />
      </div>
      <div className="mt-4 mb-5 h-7 w-2/3 rounded-full bg-skeleton" />
      <div className="flex gap-2">
        <div className="h-10 w-18 rounded-full bg-skeleton" />
        <div className="h-10 w-18 rounded-full bg-skeleton" />
      </div>
    </div>
  </div>
);

const Post = () => {
  const { memeid } = useParams();
  const [meme, setMeme] = useState<PostProps>({} as PostProps);
  const [ratio, setRatio] = useState<number>();
  const [commentsAdded, setCommentsAdded] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState<{ id: number; action: MemeAction }>();
  const removedRef = useRef<HTMLHeadingElement>(null);
  const isReportingComment = useReportCommentStore((state) => state.commentId !== null);
  const isReportingUser = useReportUserStore((state) => state.user !== null);

  const changeCount = useCallback(
    (change: number) => setCommentsAdded((added) => added + change),
    []
  );

  const missing = hasFailed ? 'This meme won’t load' : 'Meme not found';
  useTitle(loading ? undefined : (!hasFailed && meme?.title) || missing);

  useEffect(() => {
    let isCurrent = true;
    const loadMeme = async (id: number) => {
      setLoading(true);
      setHasFailed(false);
      try {
        const meme = isValidId(id) ? await fetchMeme(id) : undefined;
        if (meme?.statusCode && meme.statusCode !== 404) throw new Error(meme.message);
        if (meme?.url) rememberRatio(meme);
        // The comments would move down once the media has downloaded otherwise
        const ratio = meme?.url ? await mediaRatio(meme.url) : undefined;
        // What is known about it can be newer by now
        if (!isCurrent) return;
        setRatio(ratio);
        // The API responds with an empty object when the post doesn't exist
        if (meme?.id) rememberLikes([meme]);
        setMeme(meme);
        // It already has these, and what was done elsewhere
        useModerationChanges.setState({}, true);
        setCommentsAdded(0);
      } catch {
        if (!isCurrent) return;
        setHasFailed(true);
      }
      setLoading(false);
    };
    loadMeme(parseInt(memeid!));
    return () => {
      isCurrent = false;
    };
  }, [setMeme, memeid, attempt]);

  // Instead of the menu of the post, which is gone with it
  useEffect(() => {
    if (isFocusLost()) removedRef.current?.focus();
  }, [removed]);

  if (hasFailed)
    return (
      <Notice title="This meme won’t load" text="Check your connection, or try again in a moment.">
        <button
          type="button"
          className={primaryClassName}
          onClick={() => {
            focusPage();
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      </Notice>
    );

  if (loading) return <PostSkeleton />;

  // The API responds with an empty object when the post doesn't exist
  if (!meme?.id) {
    return <Notice title="Meme not found" text="It may have been removed, or the link is wrong." />;
  }

  if (removed?.id === meme.id) {
    return (
      <div className="mt-16 animate-appear px-5 md:px-10">
        <div role="status">
          <h1 ref={removedRef} tabIndex={-1} className={`${headingClassName} outline-none`}>
            {removed.action === 'hide' ? `Meme #${meme.id} hidden` : 'Meme removed'}
          </h1>
        </div>
        <Link className={`${secondaryClassName} mt-4`} to="/">
          Back to feed
        </Link>
      </div>
    );
  }

  return (
    <>
      <Suspense>
        {isReportingComment && <ReportCommentModal />}
        {isReportingUser && <ReportUserModal />}
      </Suspense>
      <article className={layoutClassName}>
        <div data-can-transition className={`post-media ${mediaClassName}`}>
          <MemeLazyImage
            key={meme.id}
            id={meme.id}
            src={meme.url}
            title={meme.title}
            alt={meme.title}
            visibleByDefault={true}
            fitHeight
            ratio={ratio}
          />
        </div>
        <div className={threadClassName}>
          <div className="px-4 pt-4 pb-2">
            <MemeHeader
              key={meme.id}
              standalone
              author={meme.author}
              authorId={meme.author.id}
              createdAt={meme.createdAt}
              memeId={meme.id}
              title={meme.title}
              onRemoved={(id, action) => setRemoved({ id, action })}
            />
            <div className="sm:pl-13">
              <h1 className="mt-2 mb-1 text-xl leading-snug font-semibold wrap-anywhere md:text-2xl">
                {meme.title}
              </h1>
              <InteractiveButtons
                memeId={parseInt(memeid!, 10)}
                memeTitle={meme.title}
                liked={meme.likes.length !== 0}
                comments={meme._count.comments + commentsAdded}
                likes={meme._count.likes}
                standalone
              />
            </div>
          </div>
          <div className="border-t">
            <InteractiveComments
              memeId={parseInt(memeid!, 10)}
              ownerId={meme.author.id}
              comments={meme.comments}
              total={meme._count.comments}
              onCountChange={changeCount}
            />
          </div>
        </div>
      </article>
    </>
  );
};

export default Post;
