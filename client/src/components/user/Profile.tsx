import { faComment, faPen, faHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from 'components/Crowd';
import Notice from 'components/Notice';
import { primaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { useMemeThumbnails } from 'hooks/useMemeThumbnails';
import useStartUpload from 'hooks/useStartUpload';
import useTitle from 'hooks/useTitle';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useParams } from 'react-router';
import { shortForm } from 'utils/format';
import { isVideo, memePath, resized, videoPoster } from 'utils/meme';
import ProfileHeader from './ProfileHeader';
import { SocialMediaLink } from './SocialMedias';
import { fetchUser } from './UserAPI';

export type UserProfileData = {
  id: number;
  username: string;
  displayname?: string;
  role: string;
  banner?: string;
  photo?: string;
  memes?: Array<Post>;
  socialMedias?: Array<SocialMediaLink>;
  _count: { memes: number; likedMemes: number };
  errors?: { User: string };
};

export type Post = {
  id: number;
  title: string;
  url: string;
  _count?: { comments: number; likes: number };
};

const THUMBNAIL_WIDTHS = [160, 320, 480, 640];
// Has to match the columns of the posts. Without it, browsers pick an image as wide as the screen.
const THUMBNAIL_SIZES =
  '(min-width: 1312px) 240px, (min-width: 1024px) 22vw, (min-width: 640px) 33vw, 50vw';

/** Takes up a square until it has loaded, which is when its real size is known. */
const Thumbnail = ({ url }: { url: string }) => {
  const className = 'aspect-[auto_1/1] h-auto w-full bg-raised';

  if (isVideo(url)) {
    return (
      <video
        className={className}
        controls
        muted
        playsInline
        preload="none"
        poster={videoPoster(url)}
      >
        <source src={url} type="video/mp4" />
      </video>
    );
  }

  return (
    <img
      // `loading` and `sizes` only work when they're set before `src`
      loading="lazy"
      sizes={THUMBNAIL_SIZES}
      srcSet={THUMBNAIL_WIDTHS.map((w) => `${resized(url, w)} ${w}w`).join(', ')}
      src={resized(url, 320)}
      className={`${className} transition-transform duration-200 ease-[ease]
        motion-safe:group-hover:scale-105`}
      alt=""
    />
  );
};

/** On top, because the controls of a video are at the bottom. */
const Counts = ({ likes, comments }: { likes: number; comments: number }) => (
  <div
    aria-hidden
    className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-4 bg-linear-to-b
      from-black/70 to-transparent pt-2 pb-8 text-sm text-white opacity-0 transition-opacity
      duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
  >
    <span>
      <FontAwesomeIcon icon={faHeart} className="mr-1 text-once" />
      {shortForm(likes)}
    </span>
    <span>
      <FontAwesomeIcon icon={faComment} className="mr-1" />
      {shortForm(comments)}
    </span>
  </div>
);

const screens = [window.matchMedia('(min-width: 640px)'), window.matchMedia('(min-width: 1024px)')];
const onScreenChange = (callback: () => void) => {
  for (const screen of screens) screen.addEventListener('change', callback);
  return () => {
    for (const screen of screens) screen.removeEventListener('change', callback);
  };
};
/** 2 on phones, 3 on tablets and 4 on anything wider. */
const columnCount = () => 2 + screens.filter(({ matches }) => matches).length;

/**
 * Masonry where every post has a fixed column. CSS `columns` would balance them again whenever an
 * image loads, which moves posts to other columns.
 */
const Posts = ({ posts }: { posts: Post[] }) => {
  const columns = useSyncExternalStore(onScreenChange, columnCount);

  return (
    <div className="flex w-full gap-3 px-3 pb-12 text-sm font-semibold sm:gap-5 sm:px-6">
      {Array.from({ length: columns }, (_, column) => (
        <div key={column} className="flex min-w-0 flex-1 flex-col gap-5">
          {posts
            .filter((_, index) => index % columns === column)
            .map(({ id, title, url, _count }) => (
              <a
                key={id}
                className="group block rounded-photocard wrap-anywhere"
                href={memePath(id, title)}
                aria-description={_count && `${_count.likes} likes, ${_count.comments} comments`}
              >
                <div className="relative overflow-hidden rounded-photocard">
                  <Thumbnail url={url} />
                  {_count && <Counts {..._count} />}
                </div>
                <span className="mt-2 line-clamp-2 group-hover:text-accent">{title}</span>
              </a>
            ))}
        </div>
      ))}
    </div>
  );
};

const UNABLE_TO_LOAD = 'Unable to load this profile';

const Profile = () => {
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState<UserProfileData>();
  const { username } = useParams();
  const { user } = useAuth();
  const isOwn = username === user?.username;
  const upload = useStartUpload();
  useTitle(username);
  useMemeThumbnails();

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    fetchUser(username as string)
      .then((d) => {
        // Not a profile when the API fails
        if (!d.id && !d.errors) throw new Error(d.message);
        return d;
      })
      .catch(() => ({ errors: { User: UNABLE_TO_LOAD } }))
      .then((d) => {
        if (!isCurrent) return;
        setLoaded(d);
        setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [username]);

  // Undefined while loading. Everything above the posts keeps its size, so that nothing moves.
  const data = loading ? undefined : loaded;
  if (data?.errors?.User)
    return (
      <Notice
        title={data.errors.User}
        text={
          data.errors.User === UNABLE_TO_LOAD
            ? 'Please try again later.'
            : 'Check the spelling of the username, or look around for somebody else.'
        }
      />
    );

  return (
    <div aria-busy={!data} data-can-transition={data && ''}>
      {data?._count?.memes === 0 && <Crowd />}
      <div className="relative min-h-screen-mobile w-full md:border-x">
        <ProfileHeader profile={data} />
        {isOwn && (
          <a
            href="/profile/settings"
            className="absolute top-3 right-3 rounded-full bg-card px-4 py-2 text-sm font-semibold
              outline-offset-2 transition-[color,scale] duration-150 ease-out hover:text-accent
              focus-visible:outline-2 motion-safe:active:scale-[0.97]"
          >
            <FontAwesomeIcon icon={faPen} className="mr-2" />
            Edit profile
          </a>
        )}
        {data?._count?.memes === 0 ? (
          <div className="relative min-h-[55vh] px-4 sm:px-6">
            <p className="font-display text-3xl leading-none sm:text-4xl">Waiting in the wings</p>
            <p className="mt-3 text-muted">
              {isOwn ? 'You haven’t' : `${data.username} hasn’t`} posted yet.
            </p>
            {isOwn && (
              <button type="button" className={`${primaryClassName} mt-4`} onClick={upload}>
                Upload a meme
              </button>
            )}
          </div>
        ) : (
          <Posts posts={data?.memes ?? []} />
        )}
      </div>
    </div>
  );
};

export default Profile;
