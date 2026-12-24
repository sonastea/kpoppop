import { useAutoAnimate } from '@formkit/auto-animate/react';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { cardClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import throttle from 'lodash/throttle';
import { Suspense, lazy, useEffect, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { memePath } from 'utils/meme';
import type { MemeAction } from './ConfirmationDialog';
import useUploadMemeStore from './hooks/useUploadMeme';
import InteractiveButtons from './InteractiveButtons';
import { fetchMemes } from './MemeAPI';
import MemeLazyImage from './MemeLazyImage';
import MemeHeader from './MemeHeader';
import MemesSkeletonLoader from './MemesSkeletonLoader';

// None of these are needed to see the memes, so they load afterwards or when they're opened
const LoginModal = lazy(() => import('../user/LoginModal'));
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

const Memes = ({ onRemoved }: { onRemoved?: (id: number) => void }) => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Meme[]>([]);
  const [loading, setLoading] = useState(true);
  const [postsRef] = useAutoAnimate<HTMLUListElement>();

  const showUploadMeme = useUploadMemeStore((state) => state.showUploadMeme);
  // Stays mounted after closing it, so that a half finished post isn't lost
  const [uploadOpened, setUploadOpened] = useState(showUploadMeme);
  if (showUploadMeme && !uploadOpened) setUploadOpened(true);

  useEffect(() => {
    let cursor = 0;
    let isFetching = false;
    let reachedEnd = false;

    const loadPosts = async () => {
      if (isFetching || reachedEnd) return;
      isFetching = true;
      setLoading(true);

      try {
        const memes: Meme[] = await fetchMemes(cursor);
        if (memes.length === 0) {
          reachedEnd = true;
        } else {
          const isFirstPage = cursor === 0;
          cursor = memes[memes.length - 1].id;
          setPosts((prev) => (isFirstPage ? memes : [...prev, ...memes]));
        }
      } catch (error) {
        if (cursor === 0 && error instanceof Error && error.message === 'Failed to fetch') {
          toast.error('Unable to fetch memes. Please try again later.');
        }
      } finally {
        isFetching = false;
        setLoading(false);
      }
    };

    const handleScroll = throttle(() => {
      const bottom = window.innerHeight + window.scrollY;
      if (bottom >= document.body.scrollHeight - SCROLL_MARGIN) loadPosts();
    }, 250);

    loadPosts();
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      handleScroll.cancel();
    };
  }, []);

  const removeMemeFromList = (memeId: number, action: MemeAction) => {
    setPosts((posts) => posts.filter((meme) => meme.id !== memeId));
    onRemoved?.(memeId);
    toast.success(action === 'hide' ? `Meme #${memeId} hidden.` : 'Meme removed.');
  };

  return (
    <>
      <Suspense>{!user && <LoginModal />}</Suspense>
      <Suspense>{uploadOpened && <UploadMeme />}</Suspense>
      <ul
        className="meme-container flex flex-col gap-3 sm:gap-5 sm:max-lg:mx-auto sm:max-lg:max-w-2xl
          sm:max-lg:pt-3"
        ref={postsRef}
      >
        {loading && posts.length === 0 && <MemesSkeletonLoader />}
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

      <div id="scroll-load-div" className="page-number flex justify-center p-5 text-muted">
        {loading && <FontAwesomeIcon icon={faSpinner} spin />}
      </div>
    </>
  );
};

export default Memes;
