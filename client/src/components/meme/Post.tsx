import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Notice from 'components/Notice';
import { cardClassName, headingClassName, secondaryClassName } from 'components/styles';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import useTitle from 'hooks/useTitle';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { MemeAction } from './ConfirmationDialog';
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

const Post = () => {
  const { memeid } = useParams();
  const [meme, setMeme] = useState<PostProps>({} as PostProps);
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
        setMeme(await fetchMeme(id));
        setCommentsAdded(0);
      } catch {
        setHasFailed(true);
      }
      setLoading(false);
    };
    loadMeme(parseInt(memeid!));
  }, [setMeme, memeid]);

  if (hasFailed) return <Notice title="Unable to load this post" text="Please try again later." />;

  if (loading)
    return (
      <div className="flex h-64 items-center justify-center text-2xl text-muted">
        <FontAwesomeIcon icon={faSpinner} spin />
      </div>
    );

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
      <div className="mx-auto mt-16 px-4 text-center">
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
      <article
        className={`${cardClassName} mx-auto mb-6 w-full max-w-6xl max-md:rounded-none
          max-md:border-x-0 max-md:border-t-0 md:my-6 md:grid md:w-[calc(100%-2rem)]
          md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:gap-2 md:p-4`}
      >
        <div data-can-transition className="post-media self-start md:sticky md:top-20">
          <MemeLazyImage
            key={meme.id}
            id={meme.id}
            src={meme.url}
            title={meme.title}
            alt={meme.title}
            visibleByDefault={true}
            fitHeight
          />
        </div>
        <div className="min-w-0">
          <div className="px-4 pt-4 pb-4 md:pt-1">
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
            />
          </div>
          <div className="divide-y border-t">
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
