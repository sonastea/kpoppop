import { faComment, faGear, faHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import Notice from 'components/Notice';
import { useAuth } from 'contexts/AuthContext';
import { useMemeThumbnails } from 'hooks/useMemeThumbnails';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useParams } from 'react-router';
import { shortForm } from 'utils/format';
import { gradientFor } from 'utils/gradient';
import { isVideo, memePath, resized, videoPoster } from 'utils/meme';
import SocialMedias, { SocialMediaLink } from './SocialMedias';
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
  '(min-width: 1536px) 256px, (min-width: 1280px) 17vw, (min-width: 768px) 25vw, 33vw';

const Count = ({ count, label }: { count?: number; label: string }) => (
  <div className="m-3 flex flex-col text-center">
    <span className="text-xl font-bold tracking-wide">{count ?? <>&nbsp;</>}</span>
    <span className="text-sm text-gray-600">{label}</span>
  </div>
);

const Banner = ({ banner }: { banner: string }) => (
  <a className="block h-full" href={banner}>
    <picture>
      <source media="(max-width: 639px)" srcSet={resized(banner, 448)} />
      {/* Cropped to what is visible on the narrowest of these screens */}
      <source srcSet={`${resized(banner, 1536, 480)} 1x, ${resized(banner, 1920, 600)} 2x`} />
      <img
        fetchPriority="high"
        className="h-full w-full object-cover"
        src={banner}
        alt="profile-banner"
      />
    </picture>
  </a>
);

/** Takes up a square until it has loaded, which is when its real size is known. */
const Thumbnail = ({ url }: { url: string }) => {
  const className = 'aspect-[auto_1/1] h-auto w-full rounded-lg bg-gray-100';

  if (isVideo(url)) {
    return (
      <video className={className} controls muted preload="none" poster={videoPoster(url)}>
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

const wideScreen = window.matchMedia('(min-width: 768px)');
const onScreenChange = (callback: () => void) => {
  wideScreen.addEventListener('change', callback);
  return () => wideScreen.removeEventListener('change', callback);
};

/**
 * Masonry where every post has a fixed column. CSS `columns` would balance them again whenever an
 * image loads, which moves posts to other columns.
 */
const Posts = ({ posts }: { posts: Post[] }) => {
  const columns = useSyncExternalStore(onScreenChange, () => (wideScreen.matches ? 4 : 3));

  return (
    <div className="flex w-full gap-3 p-3 text-center text-xs font-semibold md:text-lg">
      {Array.from({ length: columns }, (_, column) => (
        <div key={column} className="flex min-w-0 flex-1 flex-col gap-6">
          {posts
            .filter((_, index) => index % columns === column)
            .map(({ id, title, url, _count }) => (
              <a
                key={id}
                className="group mx-auto w-full wrap-break-word transition-transform duration-200
                  ease-[ease] motion-safe:hover:-translate-y-1 xl:w-2/3"
                href={memePath(id, title)}
                aria-description={_count && `${_count.likes} likes, ${_count.comments} comments`}
              >
                <div className="relative overflow-hidden rounded-lg">
                  <Thumbnail url={url} />
                  {_count && <Counts {..._count} />}
                </div>
                {title}
              </a>
            ))}
        </div>
      ))}
    </div>
  );
};

const Profile = () => {
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState<UserProfileData>();
  const [showDisplayName, setShowDisplayName] = useState(false);
  const { username } = useParams();
  const { user } = useAuth();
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
      .catch(() => ({ errors: { User: 'Unable to load this profile. Please try again later.' } }))
      .then((d) => {
        if (!isCurrent) return;
        setLoaded(d);
        setShowDisplayName(!!d.displayname);
        setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [username]);

  // Undefined while loading. Everything above the posts keeps its size, so that nothing moves.
  const data = loading ? undefined : loaded;
  if (data?.errors?.User) return <Notice message={data.errors.User} />;

  return (
    <div aria-busy={!data} data-can-transition={data && ''}>
      <div className="mx-auto h-auto w-full max-w-(--breakpoint-2xl)">
        <div className="h-[192px] w-full bg-gray-100">
          {data &&
            (data.banner ? (
              <Banner banner={data.banner} />
            ) : (
              <div className="h-full" style={{ backgroundImage: gradientFor(data.username) }} />
            ))}
        </div>

        <div className="mb-6 flex h-full w-full min-w-0 flex-col items-stretch">
          <div className="flex h-auto w-full flex-wrap justify-center">
            <div className="order-1 flex w-full justify-center lg:order-2 lg:w-1/3">
              <Count count={data?._count.memes} label="Posts" />
              <Count count={data?._count.likedMemes} label="Likes" />
            </div>
            <div className="flex w-full justify-center lg:order-2 lg:w-1/4">
              <div className="relative w-[74px] sm:w-[152px]">
                {data ? (
                  <a className="rounded-full" href={data.photo || undefined}>
                    <Avatar
                      photo={data.photo}
                      alt="profile"
                      className="mt-[-50%] aspect-square w-full rounded-full border border-black
                        bg-white"
                    />
                  </a>
                ) : (
                  <div className="mt-[-50%] aspect-square rounded-full bg-gray-200" />
                )}
                {data && username === user?.username && (
                  <div className="absolute top-0 right-[-15px] text-xs md:text-sm">
                    <a
                      aria-label="Profile settings"
                      href="/profile/settings"
                      className="w-full text-gray-500 hover:text-once"
                    >
                      <FontAwesomeIcon icon={faGear} className="hover:animate-spin-slow" />
                    </a>
                  </div>
                )}
              </div>
            </div>
            <div className="min-h-12 w-full lg:order-3 lg:w-1/3">
              <SocialMedias socialMedias={data?.socialMedias} />
            </div>
          </div>
          <div className="fit-content mx-auto">
            {data ? (
              <h3
                onClick={() => setShowDisplayName((display) => !display)}
                className="text-3xl leading-normal lg:m-6 lg:text-4xl"
              >
                {showDisplayName ? (
                  <>
                    {data.displayname}
                    <span className="text-thrice"> *</span>
                  </>
                ) : (
                  data.username
                )}
              </h3>
            ) : (
              <div
                className="w-48 rounded-full bg-gray-200 text-3xl leading-normal lg:m-6 lg:text-4xl"
              >
                &nbsp;
              </div>
            )}
          </div>
        </div>
        <Posts posts={data?.memes ?? []} />
      </div>
    </div>
  );
};

export default Profile;
