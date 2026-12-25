import { faComment, faHeart } from '@fortawesome/free-regular-svg-icons';
import { faHeart as fasHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { counted, shortForm } from 'utils/format';
import { memePath } from 'utils/meme';
import useLikes from './hooks/useLikes';
import { fetchMeme, likeMeme, unlikeMeme } from './MemeAPI';

type InteractiveButtonProps = {
  memeId: number;
  memeTitle: string;
  liked: boolean;
  comments: number;
  likes: number;
  /** On its own page, where the comments are below it. */
  standalone?: boolean;
};

const FAILED = 'Unable to update your like.';
const LOGGED_OUT = { title: 'Log in to like this meme' };

const pillClassName =
  'inline-flex h-10 items-center gap-2 rounded-full border border-transparent bg-raised px-4 ' +
  'text-sm font-semibold tabular-nums transition-[background-color,color,scale] duration-150 ' +
  'hover:bg-tint hover:text-accent active:bg-tint motion-safe:active:scale-[0.97]';

const InteractiveButtons = (props: InteractiveButtonProps) => {
  const { user } = useAuth();
  const { memeId, memeTitle, comments, standalone } = props;
  const { liked, likes } = useLikes((likes) => likes[memeId]) ?? props;
  // Hearts that were liked before shouldn't animate when they load
  const [hasChanged, setChanged] = useState(false);
  const isSaving = useRef(false);
  const askToLogIn = useLoginPrompt((state) => state.ask);

  const show = (liked: boolean, likes: number) => useLikes.setState({ [memeId]: { liked, likes } });

  /** The API can have saved it without us knowing, so ask before taking it back. */
  const showSaved = async () => {
    try {
      const saved = await fetchMeme(memeId);
      const isLiked = saved.likes.length > 0;
      show(isLiked, saved._count.likes);
      return isLiked;
    } catch {
      show(liked, likes);
      return liked;
    }
  };

  const handleLiked = async () => {
    if (!user?.id) {
      askToLogIn(LOGGED_OUT);
      return;
    }
    if (isSaving.current) return;

    // Shows it right away, and takes it back when it fails
    isSaving.current = true;
    show(!liked, likes + (liked ? -1 : 1));
    setChanged(true);
    try {
      const response = await (liked ? unlikeMeme(memeId) : likeMeme(memeId));
      const result = liked ? response.UnlikeMeme : response.LikeMeme;
      if (result === true) return;
      if (response.statusCode === 403) {
        show(liked, likes);
        askToLogIn(LOGGED_OUT);
      } else if ((await showSaved()) === liked) {
        toast.error(result?.error ?? FAILED);
      }
    } catch {
      if ((await showSaved()) === liked) toast.error(FAILED);
    } finally {
      isSaving.current = false;
    }
  };

  return (
    <div className="flex gap-2">
      <button
        type="button"
        className={`like ${pillClassName} aria-pressed:border-primary aria-pressed:bg-tint
          aria-pressed:text-accent`}
        aria-pressed={liked}
        aria-label={`Like, ${counted(likes, 'like')}`}
        onClick={handleLiked}
      >
        <FontAwesomeIcon
          className={liked ? `liked text-lg ${hasChanged ? 'just-liked' : ''}` : 'text-lg'}
          icon={liked ? fasHeart : faHeart}
        />
        <span
          key={shortForm(likes)}
          // Goes up with one more, and down with one less
          className={hasChanged ? `animate-appear ${liked ? '' : '[--from:-0.375rem]'}` : ''}
        >
          {shortForm(likes)}
        </span>
      </button>
      <a
        aria-label={counted(comments, 'comment')}
        className={`comments ${pillClassName}`}
        href={standalone ? '#comments' : memePath(memeId, memeTitle)}
      >
        <FontAwesomeIcon className="text-lg" icon={faComment} />
        <span>{shortForm(comments)}</span>
      </a>
    </div>
  );
};

export default InteractiveButtons;
