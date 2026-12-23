import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Notice from 'components/Notice';
import { DAY } from 'Global.d';
import useReportCommentStore from 'hooks/useReportComment';
import useReportUserStore from 'hooks/useReportUser';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import InteractiveButtons from './InteractiveButtons';
import InteractiveComments, { type CommentProps } from './InteractiveComments';
import { fetchMeme } from './MemeAPI';
import MemeLazyImage from './MemeLazyImage';

const ReportCommentModal = lazy(() => import('components/user/ReportCommentModal'));
const ReportUserModal = lazy(() => import('components/user/ReportUserModal'));

type PostProps = {
  author: {
    id: number;
    username: string;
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
  const isReportingComment = useReportCommentStore((state) => state.commentId !== null);
  const isReportingUser = useReportUserStore((state) => state.user !== null);

  useEffect(() => {
    const loadMeme = async (id: number) => {
      setLoading(true);
      await fetchMeme(id).then((data: PostProps) => {
        setMeme(data);
        setCommentsAdded(0);
      });
      setLoading(false);
    };
    loadMeme(parseInt(memeid!));
  }, [setMeme, memeid]);

  if (loading)
    return (
      <div className="align-center flex h-16 items-center justify-center">
        <FontAwesomeIcon icon={faSpinner} spin />
      </div>
    );

  // The API responds with an empty object when the post doesn't exist
  if (!meme?.id) {
    return <Notice message="Post does not exist" />;
  }

  return (
    <>
      <Suspense>
        {isReportingComment && <ReportCommentModal />}
        {isReportingUser && <ReportUserModal />}
      </Suspense>
      <div className="mb-2 shadow-xs md:mx-auto md:w-3/5">
        <div className="flex flex-col overflow-auto border-x md:flex-row md:flex-wrap">
          <div
            data-can-transition
            className="post-media m-2 w-64 max-w-3xl self-center md:w-80 2xl:w-96"
          >
            <MemeLazyImage
              key={meme.id}
              id={meme.id}
              src={meme.url}
              title={meme.title}
              alt={meme.title}
              visibleByDefault={true}
            />
          </div>
          <div className="m-2 flex-1">
            <div className="text-md flex flex-col items-end hover:text-once-800 md:text-xl">
              <a href={`/user/${meme.author.username}`}>{meme.author.username}</a>
              <span className="text-xs text-slate-500 sm:text-sm">
                {DAY(meme.createdAt).fromNow(false)}{' '}
              </span>
            </div>
            <div className="grid h-3/4 content-center text-sm md:text-xl">{meme.title}</div>
          </div>
        </div>
        <div className="border-x border-t border-gray-300">
          <InteractiveButtons
            memeId={parseInt(memeid!, 10)}
            memeTitle={meme.title}
            liked={meme.likes.length !== 0}
            comments={meme._count.comments + commentsAdded}
            likes={meme._count.likes}
          />
        </div>
        <div className="divide-y divide-gray-300 border border-gray-300">
          <InteractiveComments
            memeId={parseInt(memeid!, 10)}
            ownerId={meme.author.id}
            comments={meme.comments}
            onCountChange={(change) => setCommentsAdded((added) => added + change)}
          />
        </div>
      </div>
    </>
  );
};

export default Post;
