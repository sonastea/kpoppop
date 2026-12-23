import { faComment, faHeart } from '@fortawesome/free-regular-svg-icons';
import { faHeart as fasHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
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

const { format: shortForm } = Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const InteractiveButtons = (props: InteractiveButtonProps) => {
  const { user } = useAuth();
  const { memeId, memeTitle, comments } = props;
  const [liked, setLiked] = useState(props.liked);
  const [likes, setLikes] = useState(props.likes);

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
    } else if (response.statusCode === 403) {
      toast.warning(LOGGED_OUT_MESSAGE);
    } else {
      toast.error(result?.error ?? 'Unable to update your like.');
    }
  };

  return (
    <div className="flex flex-wrap justify-center py-2 md:py-4">
      <div className="flex w-20 items-center justify-center">
        <div
          className="like group p-0.5 focus-visible:bg-red-500/40 focus-visible:outline-1"
          role="button"
          aria-label="like"
          onClick={handleLiked}
          onKeyDown={(e) => {
            if (e.code === 'Space' || e.code === 'Enter') {
              handleLiked();
            }
          }}
          tabIndex={0}
        >
          {liked ? (
            <FontAwesomeIcon
              className="liked group-hover:text-red-500/80 group-focus-visible:text-red-500/80
                md:text-lg"
              icon={fasHeart}
            />
          ) : (
            <FontAwesomeIcon className="group-hover:text-red-500 md:text-lg" icon={faHeart} />
          )}
          <span className="ml-1 overflow-hidden text-gray-700 group-hover:text-red-500">
            {shortForm(likes)}
          </span>
        </div>
      </div>
      <div className="comments flex w-20 items-center justify-center">
        <a
          role="button"
          aria-label="comments"
          className="comments group p-0.5 focus-visible:bg-cyan-500/40"
          href={memePath(memeId, memeTitle)}
        >
          <FontAwesomeIcon
            className="comments group-hover:text-cyan-500 md:text-lg"
            icon={faComment}
          />
          <span className="ml-1 overflow-hidden text-gray-700 group-hover:text-cyan-500">
            {shortForm(comments)}
          </span>
        </a>
      </div>
    </div>
  );
};

export default InteractiveButtons;
