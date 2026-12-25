import { useAutoAnimate } from '@formkit/auto-animate/react';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Lightstick from 'components/Lightstick';
import { cardClassName, primaryClassName, secondaryClassName } from 'components/styles';
import throttle from 'lodash/throttle';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { memePath } from 'utils/meme';
import { listMotion } from 'utils/motion';
import type { MemeAction } from './ConfirmationDialog';
import { rememberLikes } from './hooks/useLikes';
import useUploadMemeStore from './hooks/useUploadMeme';
import InteractiveButtons from './InteractiveButtons';
import { fetchMemes } from './MemeAPI';
import MemeLazyImage from './MemeLazyImage';
import MemeHeader from './MemeHeader';
import MemesSkeletonLoader from './MemesSkeletonLoader';

// None of these are needed to see the memes, so they load afterwards or when they're opened
const UploadMeme = lazy(() => import('./UploadMeme'));

// Start loading slightly early. Scroll positions are fractional on some screens, so waiting for the
// exact bottom could mean never getting there.
const SCROLL_MARGIN = 200;

type Meme = {
  author: { username: string; photo?: string | null };
  active: boolean;
  authorId: number;
  id: number;
  title: string;
  url: string;
  createdAt: string;
  likes: { id: number }[];
  _count: {
    comments: number;
    likes: number;
  };
};

type FeedStatusProps = {
  isEmpty: boolean;
  loading: boolean;
  hasFailed: boolean;
  hasReachedEnd: boolean;
  onRetry: () => void;
  onUpload?: () => void;
};

/** What is below the last post, or in place of the posts when there are none. */
const FeedStatus = (props: FeedStatusProps) => {
  const { isEmpty, loading, hasFailed, hasReachedEnd, onRetry, onUpload } = props;

  return (
    <div
      role="status"
      className={`px-4 text-center text-muted
        ${isEmpty && (!loading || hasFailed) ? 'py-16' : 'p-5'}`}
    >
      {loading && !isEmpty && !hasFailed && (
        <FontAwesomeIcon icon={faSpinner} spin title="Loading" />
      )}
      {isEmpty && (!loading || hasFailed) && (
        <Lightstick className="mx-auto mb-5 h-36 origin-bottom rotate-6 animate-wave" />
      )}
      {hasFailed && (
        <>
          <p className={isEmpty ? 'font-display text-2xl text-ink' : ''}>
            {isEmpty ? 'The memes won’t load' : 'Unable to load more memes.'}
          </p>
          {isEmpty && <p className="mt-1">Check your connection, or try again in a moment.</p>}
          <button
            type="button"
            className={`${secondaryClassName} mt-4`}
            aria-disabled={loading}
            onClick={onRetry}
          >
            {loading ? 'Trying again…' : 'Try again'}
          </button>
        </>
      )}
      {!loading &&
        hasReachedEnd &&
        (isEmpty ? (
          <>
            <p className="font-display text-2xl text-ink">No memes yet</p>
            <p className="mt-1">Be the first to upload one.</p>
            {onUpload && (
              <button type="button" className={`${primaryClassName} mt-4`} onClick={onUpload}>
                Upload a meme
              </button>
            )}
          </>
        ) : (
          <p>That’s all of them. You’ve seen every meme!</p>
        ))}
    </div>
  );
};

type Snapshot = { posts: Meme[]; cursor: number; hasReachedEnd: boolean };

/** The feed as it was left, by the visit in the history of the browser, to go back to. */
const snapshots = new Map<string, Snapshot>();

type MemesProps = {
  onRemoved?: (id: number) => void;
  /** Offered when there are no posts. */
  onUpload?: () => void;
  /** Identifies this visit, which continues where it was left when going back to it. */
  visit?: string;
};

const Memes = ({ onRemoved, onUpload, visit }: MemesProps) => {
  const [restored] = useState(() => (visit ? snapshots.get(visit) : undefined));
  const [posts, setPosts] = useState<Meme[]>(restored?.posts ?? []);
  const [loading, setLoading] = useState(!restored);
  const listRef = useRef<HTMLUListElement>(null);
  const isRetrying = useRef(false);
  const [hasFailed, setFailed] = useState(false);
  const [hasReachedEnd, setReachedEnd] = useState(restored?.hasReachedEnd ?? false);
  const loadMore = useRef(() => {});
  const [postsRef] = useAutoAnimate<HTMLUListElement>({
    ...listMotion,
    // Posts are as high as the screen
    duration: 300,
  });
  const animatedRef = useCallback((list: HTMLUListElement | null) => {
    listRef.current = list;
    postsRef(list);
  }, []);
  const latestPosts = useRef(posts);
  latestPosts.current = posts;
  const latestVisit = useRef(visit);
  latestVisit.current = visit;

  const showUploadMeme = useUploadMemeStore((state) => state.showUploadMeme);
  // Stays mounted after closing it, so that a half finished post isn't lost
  const [uploadOpened, setUploadOpened] = useState(showUploadMeme);
  if (showUploadMeme && !uploadOpened) setUploadOpened(true);

  useEffect(() => {
    let cursor = restored?.cursor ?? 0;
    let isFetching = false;
    let reachedEnd = restored?.hasReachedEnd ?? false;

    const loadPosts = async () => {
      if (isFetching || reachedEnd) return;
      isFetching = true;
      setLoading(true);

      try {
        const memes: Meme[] = await fetchMemes(cursor);
        if (!Array.isArray(memes)) throw new Error('Not a list of memes');
        setFailed(false);
        rememberLikes(memes);
        if (memes.length === 0) {
          reachedEnd = true;
          setReachedEnd(true);
        } else {
          const isFirstPage = cursor === 0;
          cursor = memes[memes.length - 1].id;
          setPosts((prev) => (isFirstPage ? memes : [...prev, ...memes]));
        }
      } catch {
        setFailed(true);
      } finally {
        isFetching = false;
        setLoading(false);
      }
    };

    const handleScroll = throttle(() => {
      const bottom = window.innerHeight + window.scrollY;
      if (bottom >= document.body.scrollHeight - SCROLL_MARGIN) loadPosts();
    }, 250);

    loadMore.current = loadPosts;
    if (!restored) loadPosts();
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      handleScroll.cancel();
      const posts = latestPosts.current;
      if (latestVisit.current && posts.length > 0)
        snapshots.set(latestVisit.current, { posts, cursor, hasReachedEnd: reachedEnd });
    };
  }, []);

  useEffect(() => {
    // The button to try again is gone once it worked
    if (isRetrying.current && !loading && !hasFailed) listRef.current?.focus();
    if (!loading) isRetrying.current = false;
  }, [loading, hasFailed]);

  const retry = () => {
    isRetrying.current = true;
    loadMore.current();
  };

  const removeMemeFromList = (memeId: number, action: MemeAction) => {
    setPosts((posts) => posts.filter((meme) => meme.id !== memeId));
    onRemoved?.(memeId);
    toast.success(action === 'hide' ? `Meme #${memeId} hidden.` : 'Meme removed.');
  };

  return (
    <>
      <Suspense>{uploadOpened && <UploadMeme />}</Suspense>
      <ul
        className="meme-container flex flex-col gap-3 outline-none sm:gap-5 sm:max-lg:mx-auto
          sm:max-lg:max-w-2xl sm:max-lg:pt-3"
        // Only once there are posts, because the first ones should just be there
        ref={posts.length > 0 ? animatedRef : listRef}
        tabIndex={-1}
        data-can-transition={posts.length > 0 ? '' : undefined}
      >
        {loading && !hasFailed && posts.length === 0 && <MemesSkeletonLoader />}
        {posts.map((meme, index) => {
          return (
            <li
              className={`${cardClassName} w-full py-4 max-sm:rounded-none max-sm:border-x-0`}
              key={meme.id}
            >
              <div className="px-4">
                <MemeHeader
                  author={meme.author}
                  authorId={meme.authorId}
                  createdAt={meme.createdAt}
                  memeId={meme.id}
                  title={meme.title}
                  onRemoved={removeMemeFromList}
                />
              </div>
              <h2
                className="mx-4 mt-2 mb-3 text-lg leading-snug font-medium wrap-anywhere sm:text-xl"
              >
                <a className="block hover:underline" href={memePath(meme.id, meme.title)}>
                  {meme.title}
                </a>
              </h2>
              <div className="sm:px-4">
                <MemeLazyImage
                  key={meme.id}
                  id={meme.id}
                  src={meme.url}
                  title={meme.title}
                  alt={meme.title}
                  visibleByDefault={index < 2}
                />
              </div>
              <div className="px-4 pt-3">
                <InteractiveButtons
                  memeId={meme.id}
                  memeTitle={meme.title}
                  liked={meme.likes.length > 0}
                  comments={meme._count.comments}
                  likes={meme._count.likes}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <FeedStatus
        isEmpty={posts.length === 0}
        loading={loading}
        hasFailed={hasFailed}
        hasReachedEnd={hasReachedEnd}
        onRetry={retry}
        onUpload={onUpload}
      />
    </>
  );
};

export default Memes;
