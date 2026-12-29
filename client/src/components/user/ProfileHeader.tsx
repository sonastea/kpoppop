import Avatar from 'components/Avatar';
import { ReactNode, useState } from 'react';
import { shortForm } from 'utils/format';
import { bannerFor } from 'utils/banner';
import { isDataUrl, resized } from 'utils/meme';
import SocialMedias, { SocialMediaLink } from './SocialMedias';

const Count = ({ count, label }: { count?: number; label: string }) => (
  <li>
    <span className="font-bold text-ink tabular-nums">
      {count === undefined ? '–' : shortForm(count)}
    </span>{' '}
    {label}
  </li>
);

const Banner = ({ banner, username }: { banner?: string | null; username: string }) => {
  const [failed, setFailed] = useState<string>();

  if (!banner || banner === failed)
    return (
      <div
        data-testid="default-banner"
        className="h-full bg-cover bg-center"
        style={{ backgroundImage: bannerFor(username) }}
      />
    );

  return (
    <a className="block h-full" href={banner}>
      <picture>
        {!isDataUrl(banner) && (
          <>
            <source
              media="(max-width: 639px)"
              sizes="100vw"
              srcSet={[448, 896, 1344].map((w) => `${resized(banner, w)} ${w}w`).join(', ')}
            />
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
  /** Below the banner, on the right. */
  action?: ReactNode;
};

/** Everything above the posts of a profile. Settings use this as the preview. */
const ProfileHeader = ({ profile, action }: ProfileHeaderProps) => (
  <header className="mb-6 border-b pb-6 sm:mb-8 sm:pb-8">
    <div className="h-32 w-full overflow-hidden bg-skeleton sm:h-44 lg:h-56">
      {profile && <Banner banner={profile.banner} username={profile.username} />}
    </div>

    <div className="relative flow-root px-4 sm:flex sm:items-start sm:gap-6 sm:px-6">
      <div className="relative -mt-12 w-24 shrink-0 sm:-mt-14 sm:w-36">
        {profile ? (
          <a className="block rounded-full" href={profile.photo || undefined}>
            <Avatar
              large
              photo={profile.photo}
              username={profile.username}
              alt="profile"
              className="aspect-square w-full rounded-full border-4 border-page bg-tint
                object-cover"
            />
          </a>
        ) : (
          <div className="aspect-square rounded-full border-4 border-page bg-skeleton" />
        )}
      </div>

      <div className="mt-3 min-w-0 flex-1 sm:mt-4">
        {profile ? (
          <h1 className="font-display text-4xl leading-[1.08] wrap-anywhere sm:text-5xl">
            {profile.displayname || profile.username}
          </h1>
        ) : (
          <div className="w-48 rounded-full bg-skeleton text-4xl leading-[1.08] sm:text-5xl">
            &nbsp;
          </div>
        )}
        {profile?.displayname && <p className="mt-1.5 text-muted">@{profile.username}</p>}

        <div className="mt-3 flex min-h-9 flex-wrap items-center gap-x-6 gap-y-3">
          <ul className="flex gap-5 text-muted">
            <Count count={profile?._count?.memes} label="Posts" />
            <Count count={profile?._count?.likedMemes} label="Likes given" />
          </ul>
          <SocialMedias socialMedias={profile?.socialMedias} />
        </div>
      </div>
      {/* Next to the photo on phones, where the name is below both */}
      {action && <div className="absolute top-3 right-4 shrink-0 sm:static sm:mt-5">{action}</div>}
    </div>
  </header>
);

export default ProfileHeader;
