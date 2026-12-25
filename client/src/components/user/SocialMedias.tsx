import { ComponentType, lazy, Suspense } from 'react';
import type { SocialIconProps } from 'react-social-icons';

const IconPlaceholder = () => <span className="size-6 rounded-full bg-line" />;

// Has the icons of every network, which is more than the rest of the profile together
const SocialIcon = lazy(() =>
  import('react-social-icons').then(
    ({ SocialIcon }) => ({ default: SocialIcon as ComponentType<SocialIconProps> }),
    // The links work without them
    () => ({ default: () => <IconPlaceholder /> })
  )
);

type SocialMediasProps = {
  socialMedias: Array<SocialMediaLink> | undefined;
};

export type SocialMediaLink = {
  uuid: string;
  title?: string | undefined;
  url: string;
};

export type EditSocialLinkFormData = {
  title?: string | undefined;
  url: string;
};

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

const SocialMedias = ({ socialMedias: socials }: SocialMediasProps) => {
  if (!socials?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Links">
      {socials.map(({ uuid, title, url }) => (
        <li key={uuid} className="min-w-0">
          <a
            href={url}
            className="flex h-9 items-center gap-2 rounded-full bg-raised pr-4 pl-1.5 text-sm
              font-semibold transition-colors duration-150 hover:bg-tint hover:text-accent"
          >
            <Suspense fallback={<IconPlaceholder />}>
              {/* It's a link by itself, but this is already in one */}
              <SocialIcon as="span" aria-hidden style={{ width: 24, height: 24 }} url={url} />
            </Suspense>
            <span className="max-w-48 truncate">{title || hostOf(url)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
};

export default SocialMedias;
