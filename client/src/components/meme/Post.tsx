import Notice from 'components/Notice';
import { cardClassName, headingClassName, secondaryClassName } from 'components/styles';
import { useModerationChanges } from 'components/user/ModerationButtons';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import useTitle from 'hooks/useTitle';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { mediaRatio } from 'utils/meme';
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
  'mx-auto w-full max-w-2xl max-sm:pb-3 sm:px-4 sm:py-6 lg:grid lg:max-w-6xl ' +
  'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-5';
const partClassName =
  `${cardClassName} max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 ` +
  'max-lg:first:mb-3 max-lg:sm:first:mb-5';

const PostSkeleton = () => (
  <div className={layoutClassName} role="status" aria-label="Loading">
    <div className={`${partClassName} h-80 animate-pulse bg-raised lg:h-120`} />
    <div className={`${partClassName} animate-pulse p-4`}>
      <div className="flex h-10 items-center gap-2">
        <div className="size-9 rounded-full bg-raised" />
        <div className="h-4 w-1/3 rounded-full bg-raised" />
      </div>
      <div className="mt-4 mb-5 h-7 w-2/3 rounded-full bg-raised" />
      <div className="flex gap-2">
        <div className="h-10 w-18 rounded-full bg-raised" />
        <div className="h-10 w-18 rounded-full bg-raised" />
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
  const [removed, setRemoved] = useState<{ id: number; action: MemeAction }>();
  const isReportingComment = useReportCommentStore((state) => state.commentId !== null);
  const isReportingUser = useReportUserStore((state) => state.user !== null);

  useTitle(loading ? undefined : meme?.title || 'Post not found');

  useEffect(() => {
    const loadMeme = async (id: number) => {
      setLoading(true);
      setHasFailed(false);
      try {
        const meme = await fetchMeme(id);
        // The comments would move down once the media has downloaded otherwise
        setRatio(meme?.url ? await mediaRatio(meme.url) : undefined);
        // The API responds with an empty object when the post doesn't exist
        if (meme?.id) rememberLikes([meme]);
        setMeme(meme);
        // It already has these, and what was done elsewhere
        useModerationChanges.setState({}, true);
        setCommentsAdded(0);
      } catch {
        setHasFailed(true);
      }
      setLoading(false);
    };
    loadMeme(parseInt(memeid!));
  }, [setMeme, memeid]);

  if (hasFailed) return <Notice title="Unable to load this post" text="Please try again later." />;

  if (loading) return <PostSkeleton />;

  // The API responds with an empty object when the post doesn't exist
  if (!meme?.id) {
    return (
      <Notice
        title="This post doesn’t exist"
        text="It may have been removed, or the link is wrong."
      />
    );
  }

  if (removed?.id === meme.id) {
    return (
      <div className="mx-auto mt-16 animate-appear px-4 text-center">
        <h1 role="status" className={headingClassName}>
          {removed.action === 'hide' ? `Meme #${meme.id} hidden` : 'Meme removed'}
        </h1>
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
        <div
          data-can-transition
          className={`post-media ${partClassName} overflow-hidden lg:sticky lg:top-20`}
        >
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
        <div className={`${partClassName} min-w-0 max-sm:border-t`}>
          <div className="p-4 pt-3">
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
            <h1 className="mt-3 mb-4 text-xl leading-snug font-semibold wrap-anywhere md:text-2xl">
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
          <div className="border-t">
            <InteractiveComments
              memeId={parseInt(memeid!, 10)}
              ownerId={meme.author.id}
              comments={meme.comments}
              onCountChange={(change) => setCommentsAdded((added) => added + change)}
            />
          </div>
        </div>
      </article>
    </>
  );
};

export default Post;
