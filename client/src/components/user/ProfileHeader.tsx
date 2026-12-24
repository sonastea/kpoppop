import Avatar from 'components/Avatar';
import { useState } from 'react';
import { gradientFor } from 'utils/gradient';
import { isDataUrl, resized } from 'utils/meme';
import SocialMedias, { SocialMediaLink } from './SocialMedias';

const Count = ({ count, label }: { count?: number; label: string }) => (
  <div className="m-3 flex flex-col text-center">
    <span className="text-2xl font-bold tabular-nums">{count ?? <>&nbsp;</>}</span>
    <span className="text-sm text-muted">{label}</span>
  </div>
);

const Banner = ({ banner, username }: { banner?: string | null; username: string }) => {
  const [failed, setFailed] = useState<string>();

  if (!banner || banner === failed)
    return (
      <div
        data-testid="gradient"
        className="h-full"
        style={{ backgroundImage: gradientFor(username) }}
      />
    );

  return (
    <a className="block h-full" href={banner}>
      <picture>
        {!isDataUrl(banner) && (
          <>
            <source media="(max-width: 639px)" srcSet={resized(banner, 448)} />
            {/* Cropped to what is visible on the narrowest of these screens */}
            <source srcSet={`${resized(banner, 1536, 480)} 1x, ${resized(banner, 1920, 600)} 2x`} />
          </>
        )}
        <img
          fetchPriority="high"
          className="h-full w-full object-cover"
          src={banner}
          alt="profile-banner"
          onError={() => setFailed(banner)}
        />
      </picture>
    </a>
  );
};

const Name = ({ username, displayname }: { username: string; displayname?: string | null }) => {
  const [showUsername, setShowUsername] = useState(false);

  return (
    <h3
      onClick={() => setShowUsername((show) => !show)}
      className="px-3 text-center font-display text-3xl leading-normal wrap-anywhere lg:m-4
        lg:text-5xl"
    >
      {displayname && !showUsername ? (
        <>
          {displayname}
          <span className="text-accent"> *</span>
        </>
      ) : (
        username
      )}
    </h3>
  );
};

type ProfileHeaderProps = {
  /** Undefined while loading. Everything keeps its size, so that nothing moves. */
  profile?: {
    username: string;
    displayname?: string | null;
    banner?: string | null;
    photo?: string | null;
    socialMedias?: SocialMediaLink[];
    _count?: { memes: number; likedMemes: number };
  };
};

/** Everything above the posts of a profile. Settings use this as the preview. */
const ProfileHeader = ({ profile }: ProfileHeaderProps) => (
  <>
    <div className="h-48 w-full overflow-hidden bg-raised lg:h-64 2xl:rounded-b-3xl">
      {profile && <Banner banner={profile.banner} username={profile.username} />}
    </div>

    <div className="mb-6 flex h-full w-full min-w-0 flex-col items-stretch">
      <div className="flex h-auto w-full flex-wrap justify-center">
        <div className="order-1 flex w-full justify-center lg:order-2 lg:w-1/3">
          <Count count={profile?._count?.memes} label="Posts" />
          <Count count={profile?._count?.likedMemes} label="Likes" />
        </div>
        <div className="flex w-full justify-center lg:order-2 lg:w-1/4">
          <div className="relative w-[74px] sm:w-[152px]">
            {profile ? (
              <a className="rounded-full" href={profile.photo || undefined}>
                <Avatar
                  photo={profile.photo}
                  alt="profile"
                  className="mt-[-50%] aspect-square w-full rounded-full border-4 border-page
                    bg-tint object-cover"
                />
              </a>
            ) : (
              <div className="mt-[-50%] aspect-square rounded-full bg-raised" />
            )}
          </div>
        </div>
        <div className="min-h-12 w-full lg:order-3 lg:w-1/3">
          <SocialMedias socialMedias={profile?.socialMedias} />
        </div>
      </div>
      <div className="fit-content mx-auto">
        {profile ? (
          <Name username={profile.username} displayname={profile.displayname} />
        ) : (
          <div className="w-48 rounded-full bg-raised text-3xl leading-normal lg:m-6 lg:text-4xl">
            &nbsp;
          </div>
        )}
      </div>
    </div>
  </>
);

export default ProfileHeader;
