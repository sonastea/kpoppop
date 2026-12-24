import { faComment, faHeart } from '@fortawesome/free-regular-svg-icons';
import { faHeart as fasHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { shortForm } from 'utils/format';
import { memePath } from 'utils/meme';
import { likeMeme, unlikeMeme } from './MemeAPI';

type InteractiveButtonProps = {
  memeId: number;
  memeTitle: string;
  liked: boolean;
  comments: number;
  likes: number;
};

const LOGGED_OUT_MESSAGE = 'You must be logged in to like this meme.';

const pillClassName =
  'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-raised px-4 text-sm ' +
  'font-semibold tabular-nums transition-colors duration-150 hover:bg-tint';

const InteractiveButtons = (props: InteractiveButtonProps) => {
  const { user } = useAuth();
  const { memeId, memeTitle, comments } = props;
  const [liked, setLiked] = useState(props.liked);
  const [likes, setLikes] = useState(props.likes);
  // Hearts that were liked before shouldn't animate when they load
  const [hasChanged, setChanged] = useState(false);

  const handleLiked = async () => {
    if (!user?.id) {
      toast.warning(LOGGED_OUT_MESSAGE);
      return;
    }

    const response = await (liked ? unlikeMeme(memeId) : likeMeme(memeId));
    const result = liked ? response.UnlikeMeme : response.LikeMeme;
    if (result === true) {
      setLikes((likes) => likes + (liked ? -1 : 1));
      setLiked(!liked);
      setChanged(true);
    } else if (response.statusCode === 403) {
      toast.warning(LOGGED_OUT_MESSAGE);
    } else {
      toast.error(result?.error ?? 'Unable to update your like.');
    }
  };

  return (
    <div className="flex gap-2">
      <div
        className={`like ${pillClassName} hover:text-accent aria-pressed:bg-tint
          aria-pressed:text-accent`}
        role="button"
        aria-pressed={liked}
        aria-label="like"
        onClick={handleLiked}
        onKeyDown={(e) => {
          if (e.code === 'Space' || e.code === 'Enter') {
            // Space would scroll the page too
            e.preventDefault();
            handleLiked();
          }
        }}
        tabIndex={0}
      >
        {liked ? (
          <FontAwesomeIcon
            className={`liked text-lg ${hasChanged ? 'just-liked' : ''}`}
            icon={fasHeart}
          />
        ) : (
          <FontAwesomeIcon className="text-lg" icon={faHeart} />
        )}
        <span>{shortForm(likes)}</span>
      </div>
      <a
        role="button"
        aria-label="comments"
        className={`comments ${pillClassName} hover:text-accent`}
        href={memePath(memeId, memeTitle)}
      >
        <FontAwesomeIcon className="text-lg" icon={faComment} />
        <span>{shortForm(comments)}</span>
      </a>
    </div>
  );
};

export default InteractiveButtons;
