import { useAutoAnimate } from '@formkit/auto-animate/react';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { overCrowdClassName, primaryClassName, secondaryClassName } from 'components/styles';
import throttle from 'lodash/throttle';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { isFocusLost, neighborOf } from 'utils/focus';
import { mediaRatio, memePath, rememberRatio } from 'utils/meme';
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
  width?: number | null;
  height?: number | null;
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

const titleClassName = 'font-display text-4xl leading-none text-balance text-ink sm:text-5xl';

/** What is below the last post, or in place of the posts when there are none. */
const FeedStatus = (props: FeedStatusProps) => {
  const { isEmpty, loading, hasFailed, hasReachedEnd, onRetry, onUpload } = props;

  // The crowd behind the page shows once there are no more posts in front of it
  const showsCrowd = hasReachedEnd || (isEmpty && hasFailed);

  return (
    <div
      role="status"
      className={showsCrowd ? 'min-h-[min(60vh,calc(var(--crowd-height)+14rem))]' : ''}
    >
      <div
        className={`px-4 text-muted sm:px-6 ${
          showsCrowd ? `pt-12 pb-4 ${overCrowdClassName}` : 'bg-page py-5'
        }`}
      >
        {loading && !isEmpty && !hasFailed && (
          <FontAwesomeIcon className="mx-auto block" icon={faSpinner} spin title="Loading" />
        )}
        {hasFailed && (
          <>
            <p className={isEmpty ? titleClassName : ''}>
              {isEmpty ? 'The feed won’t load' : 'More memes won’t load.'}
            </p>
            {isEmpty && <p className="mt-3">Check your connection, or try again in a moment.</p>}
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
              <p className={titleClassName}>The stage is empty</p>
              <p className="mt-3">No memes yet. Post the first one.</p>
              {onUpload && (
                // There is a larger one above this on wide screens
                <button
                  type="button"
                  className={`${primaryClassName} mt-4 md:hidden`}
                  onClick={onUpload}
                >
                  Upload a meme
                </button>
              )}
            </>
          ) : (
            <>
              <p className={titleClassName}>That was the encore</p>
              <p className="mt-3">You’ve reached the end of the feed.</p>
            </>
          ))}
      </div>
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
    let isCurrent = true;
    let reachedEnd = restored?.hasReachedEnd ?? false;

    const loadPosts = async () => {
      if (isFetching || reachedEnd) return;
      isFetching = true;
      setLoading(true);

      try {
        const memes: Meme[] = await fetchMemes(cursor);
        // What is known about them can be newer by now
        if (!isCurrent) return;
        if (!Array.isArray(memes)) throw new Error('Not a list of memes');
        setFailed(false);
        rememberLikes(memes);
        memes.forEach(rememberRatio);
        // What is on the screen first would move down once their size is known otherwise
        if (cursor === 0) await Promise.all(memes.slice(0, 2).map(({ url }) => mediaRatio(url)));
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
      isCurrent = false;
      window.removeEventListener('scroll', handleScroll);
      handleScroll.cancel();
      const posts = latestPosts.current;
      if (latestVisit.current && posts.length > 0)
        snapshots.set(latestVisit.current, { posts, cursor, hasReachedEnd: reachedEnd });
    };
  }, []);

  useEffect(() => {
    // The button to try again is gone once it worked
    if (isRetrying.current && !loading && !hasFailed && isFocusLost()) listRef.current?.focus();
    if (!loading) isRetrying.current = false;
  }, [loading, hasFailed]);

  const retry = () => {
    isRetrying.current = true;
    loadMore.current();
  };

  const removeMemeFromList = (memeId: number, action: MemeAction) => {
    const post = listRef.current?.querySelector<HTMLElement>(`[data-post="${memeId}"]`);
    if (post) {
      // It can be anywhere when they didn't wait for this
      const hadFocus = isFocusLost() || post.contains(document.activeElement);
      // It's still there while it fades out
      post.inert = true;
      const next = neighborOf(post)?.querySelector<HTMLElement>('h2 a') ?? listRef.current;
      if (hadFocus) next?.focus({ preventScroll: true });
    }
    setPosts((posts) => posts.filter((meme) => meme.id !== memeId));
    onRemoved?.(memeId);
    toast.success(action === 'hide' ? `Meme #${memeId} hidden.` : 'Meme removed.');
  };

  return (
    <>
      <Suspense>{uploadOpened && <UploadMeme />}</Suspense>
      <ul
        className="meme-container flex flex-col outline-none"
        // Only once there are posts, because the first ones should just be there
        ref={posts.length > 0 ? animatedRef : listRef}
        tabIndex={-1}
        data-can-transition={posts.length > 0 ? '' : undefined}
      >
        {loading && !hasFailed && posts.length === 0 && <MemesSkeletonLoader />}
        {posts.map((meme, index) => {
          return (
            <li
              className="w-full border-b bg-page px-4 pt-4 pb-3"
              key={meme.id}
              data-post={meme.id}
            >
              <MemeHeader
                author={meme.author}
                authorId={meme.authorId}
                createdAt={meme.createdAt}
                memeId={meme.id}
                title={meme.title}
                onRemoved={removeMemeFromList}
              />
              <div className="sm:pl-13">
                <h2 className="mt-2 mb-3 text-lg leading-snug font-medium wrap-anywhere sm:mt-0">
                  <a className="block hover:underline" href={memePath(meme.id, meme.title)}>
                    {meme.title}
                  </a>
                </h2>
                <MemeLazyImage
                  key={meme.id}
                  id={meme.id}
                  src={meme.url}
                  title={meme.title}
                  alt={meme.title}
                  visibleByDefault={index < 2}
                />
                <div className="mt-2">
                  <InteractiveButtons
                    memeId={meme.id}
                    memeTitle={meme.title}
                    liked={meme.likes.length > 0}
                    comments={meme._count.comments}
                    likes={meme._count.likes}
                  />
                </div>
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
