import Crowd from 'components/Crowd';
import Icon, { Spinner } from 'components/Icon';
import { IconHeartFilled, IconMessageFilled, IconPhotoOff } from 'components/icons';
import Notice from 'components/Notice';
import { overCrowdClassName, primaryClassName, secondaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { useMemeThumbnails } from 'hooks/useMemeThumbnails';
import useOlder from 'hooks/useOlder';
import useStartUpload from 'hooks/useStartUpload';
import useTitle from 'hooks/useTitle';
import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useParams } from 'react-router';
import { focusPage, isFocusLost } from 'utils/focus';
import { shortForm } from 'utils/format';
import { isVideo, memePath, resized, videoPoster } from 'utils/meme';
import { VIDEO_KEYS, videoKeys } from 'utils/videoKeys';
import ProfileHeader from './ProfileHeader';
import { SocialMediaLink } from './SocialMedias';
import { fetchOlderPosts, fetchUser } from './UserAPI';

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

/**
 * Takes up a square until it has loaded, which is when its real size is known. Only the ones that
 * are a lot higher or wider than the rest are cropped.
 */
const Thumbnail = ({ id, title, url }: Post) => {
  const [hasFailed, setFailed] = useState(false);
  const className =
    'aspect-[auto_1/1] h-auto max-h-[180cqw] min-h-[50cqw] w-full bg-raised object-cover';

  if (hasFailed)
    return (
      <div className="grid aspect-square place-items-center bg-raised text-3xl text-muted">
        <Icon icon={IconPhotoOff} />
      </div>
    );

  if (isVideo(url)) {
    return (
      <video
        className={`${className} -outline-offset-2`}
        // Finds it when the post opens, see useMemeThumbnails
        data-image-id={id}
        aria-label={title}
        aria-keyshortcuts={VIDEO_KEYS}
        onKeyDown={videoKeys}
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
      onError={() => setFailed(true)}
    />
  );
};

/** On top, because the controls of a video are at the bottom. */
const Counts = ({ likes, comments }: { likes: number; comments: number }) => (
  <div
    aria-hidden
    className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-4 bg-linear-to-b
      from-black/70 to-transparent pt-2 pb-8 text-sm text-white opacity-0 transition-opacity
      duration-200 group-hover:opacity-100 group-focus-visible:opacity-100
      group-has-focus-visible:opacity-100"
  >
    <span>
      <Icon icon={IconHeartFilled} className="mr-1 text-once" />
      {shortForm(likes)}
    </span>
    <span>
      <Icon icon={IconMessageFilled} className="mr-1" />
      {shortForm(comments)}
    </span>
  </div>
);

const PostCard = ({ post }: { post: Post }) => {
  const { id, title, url, _count } = post;
  const link = {
    href: memePath(id, title),
    'aria-description': _count && `${_count.likes} likes, ${_count.comments} comments`,
  };
  const media = (
    <div className="@container relative overflow-hidden rounded-photocard">
      <Thumbnail {...post} />
      {_count && <Counts {..._count} />}
    </div>
  );
  const name = (
    <span className="line-clamp-2 transition-colors duration-150 group-hover:text-accent">
      {title}
    </span>
  );

  // A video has its own controls, which can't be in a link
  if (isVideo(url))
    return (
      <div className="group wrap-anywhere">
        {media}
        <a className="mt-2 block rounded-photocard" {...link}>
          {name}
        </a>
      </div>
    );

  return (
    <a className="group block space-y-2 rounded-photocard wrap-anywhere" {...link}>
      {media}
      {name}
    </a>
  );
};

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
const Columns = memo(({ posts }: { posts: Post[] }) => {
  const columns = useSyncExternalStore(onScreenChange, columnCount);

  return (
    <div className="flex w-full gap-3 px-3 pb-12 text-sm font-semibold sm:gap-5 sm:px-6">
      {Array.from({ length: columns }, (_, column) => (
        <div key={column} className="flex min-w-0 flex-1 flex-col gap-5">
          {posts
            .filter((_, index) => index % columns === column)
            .map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
        </div>
      ))}
    </div>
  );
});

type PostsProps = {
  userId: number;
  /** The newest ones. */
  posts: Post[];
  /** How many there are, also the ones that aren't loaded. */
  total: number;
};

const Posts = ({ userId, posts: newest, total }: PostsProps) => {
  const [posts, setPosts] = useState(newest);
  const endRef = useRef<HTMLDivElement>(null);
  /** How many posts there were when somebody asked for more with the button. */
  const continueAt = useRef<number>(undefined);
  const { hasMore, status, loadMore } = useOlder({
    first: newest,
    total,
    fetchBefore: (id) => fetchOlderPosts(userId, id),
    onLoaded: (older) => setPosts((prev) => [...prev, ...older]),
  });

  // Right away, as they can press something in the meantime
  useLayoutEffect(() => {
    // Also at the last one when there are no more after all
    const post = posts[Math.min(continueAt.current ?? 0, posts.length - 1)];
    if (status || continueAt.current === undefined) return;
    continueAt.current = undefined;
    if (isFocusLost() || document.activeElement === endRef.current)
      document.querySelector<HTMLElement>(`a[href^="/meme/${post.id}/"]`)?.focus();
  }, [status]);

  const retry = () => {
    continueAt.current = posts.length;
    // Instead of the button, which goes away
    endRef.current?.focus({ preventScroll: true });
    loadMore();
  };

  useEffect(() => {
    // After it fails, only the button tries again
    if (!hasMore || status) return;
    // It also tells right away when the end is still close after loading some
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) loadMore();
      },
      { rootMargin: '1000px' }
    );
    observer.observe(endRef.current!);
    return () => observer.disconnect();
    // Loading can be over before it ever rendered, and then only the posts are different
  }, [hasMore, status, posts.length]);

  return (
    <>
      <Columns posts={posts} />
      {hasMore && (
        <div
          ref={endRef}
          role="status"
          tabIndex={-1}
          className="min-h-20 px-4 pb-12 text-center text-muted outline-none"
        >
          {status === 'loading' && <Spinner title="Loading" />}
          {status === 'failed' && (
            <>
              <p>More posts won’t load.</p>
              <button type="button" className={`${secondaryClassName} mt-4`} onClick={retry}>
                Try again
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
};

const UNABLE_TO_LOAD = 'Unable to load this profile';

const Profile = () => {
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState<UserProfileData>();
  const [attempt, setAttempt] = useState(0);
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
  }, [username, attempt]);

  // Undefined while loading. Everything above the posts keeps its size, so that nothing moves.
  const data = loading ? undefined : loaded;
  if (data?.errors?.User === UNABLE_TO_LOAD)
    return (
      <Notice title={UNABLE_TO_LOAD} text="Check your connection, or try again in a moment.">
        <button
          type="button"
          className={primaryClassName}
          onClick={() => {
            focusPage();
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      </Notice>
    );
  if (data?.errors?.User)
    return <Notice title={data.errors.User} text="Check the spelling of the username." />;

  const isEmpty = data?._count?.memes === 0;

  return (
    <div aria-busy={!data} data-can-transition={data && ''}>
      {isEmpty && <Crowd />}
      <div
        // Leaves space for the crowd below the text
        className={`relative min-h-screen-mobile w-full md:border-r
          ${isEmpty ? 'pb-(--crowd-height)' : ''}`}
      >
        <div className={isEmpty ? `pb-4 ${overCrowdClassName}` : ''}>
          <ProfileHeader
            profile={data}
            action={
              isOwn && (
                <a href="/profile/settings" className={secondaryClassName}>
                  Edit profile
                </a>
              )
            }
          />
          {isEmpty && (
            <div className="px-4 sm:px-6">
              <p className="text-lg wrap-anywhere text-muted">
                {isOwn ? 'You haven’t' : `${data.username} hasn’t`} posted yet.
              </p>
              {isOwn && (
                <button type="button" className={`${primaryClassName} mt-4`} onClick={upload}>
                  Upload a meme
                </button>
              )}
            </div>
          )}
        </div>
        {data && !isEmpty && (
          <Posts
            key={data.id}
            userId={data.id}
            posts={data.memes ?? []}
            total={data._count.memes}
          />
        )}
      </div>
    </div>
  );
};

export default Profile;
