import { faGear } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import Notice from 'components/Notice';
import { useAuth } from 'contexts/AuthContext';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { isVideo, memePath } from 'utils/meme';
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
};

const DEFAULT_BANNER = '/images/default_banner_white_1920x320.png';

const Count = ({ count, label }: { count: number; label: string }) => (
  <div className="m-3 flex flex-col text-center">
    <span className="text-xl font-bold tracking-wide">{count}</span>
    <span className="text-sm text-gray-600">{label}</span>
  </div>
);

const Profile = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<UserProfileData>();
  const [showDisplayName, setShowDisplayName] = useState(false);
  const { username } = useParams();
  const { user } = useAuth();

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    fetchUser(username as string).then((d) => {
      if (!isCurrent) return;
      setData(d);
      setShowDisplayName(!!d.displayname);
      setLoading(false);
    });

    return () => {
      isCurrent = false;
    };
  }, [username]);

  if (loading || !data) return null;
  if (data.errors?.User) return <Notice message={data.errors.User} />;

  return (
    <div className="mt-nav-mobile md:mt-nav-larger">
      <div className="mx-auto h-auto w-full max-w-(--breakpoint-2xl)">
        <div className="mx-auto flex h-auto max-h-[192px] min-h-[192px] justify-center">
          <div className="w-full bg-cover bg-center">
            <a href={data.banner || DEFAULT_BANNER}>
              <picture>
                {data.banner && (
                  <source media="(max-width: 639px)" srcSet={`${data.banner}?tr=w-448`} />
                )}
                <img
                  className="h-full w-full object-cover"
                  src={data.banner || DEFAULT_BANNER}
                  alt="profile-banner"
                />
              </picture>
            </a>
          </div>
        </div>

        <div className="mb-6 flex h-full w-full min-w-0 flex-col items-stretch">
          <div className="flex h-auto w-full flex-wrap justify-center">
            <div className="order-1 flex w-full justify-center lg:order-2 lg:w-1/3">
              <Count count={data._count.memes} label="Posts" />
              <Count count={data._count.likedMemes} label="Likes" />
            </div>
            <div className="flex w-full justify-center lg:order-2 lg:w-1/4">
              <div className="relative max-w-[96px] sm:max-w-[152px]">
                <a className="rounded-full" href={data.photo || undefined}>
                  <Avatar
                    photo={data.photo}
                    alt="profile"
                    className="mt-[-50%] aspect-square rounded-full border border-black bg-white"
                  />
                </a>
                {username === user?.username && (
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
            <div className="w-full lg:order-3 lg:w-1/3">
              <SocialMedias socialMedias={data.socialMedias} />
            </div>
          </div>
          <div className="fit-content mx-auto">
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
          </div>
        </div>
        <div
          className="w-full columns-3 gap-3 space-y-6 p-3 text-center text-xs md:columns-4
            md:text-lg"
        >
          {data.memes?.map((meme) => {
            return (
              <div key={meme.id} className="inline-flex text-center font-semibold">
                <a className="w-full xl:w-2/3" href={memePath(meme.id, meme.title)}>
                  {isVideo(meme.url) ? (
                    <video key={meme.title} className="w-full rounded-lg" controls muted>
                      <source src={meme.url} type="video/mp4" />
                    </video>
                  ) : (
                    <img
                      loading="lazy"
                      className="w-full rounded-lg object-cover"
                      src={`${meme.url}?tr=w-640`}
                      alt=""
                    />
                  )}
                  {meme.title}
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Profile;
