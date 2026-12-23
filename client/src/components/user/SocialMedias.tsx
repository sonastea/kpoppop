import { lazy, Suspense } from 'react';

// Has the icons of every network, which is more than the rest of the profile together
const SocialIcon = lazy(() =>
  import('react-social-icons').then(({ SocialIcon }) => ({ default: SocialIcon }))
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

const SocialMedias = ({ socialMedias: socials }: SocialMediasProps) => {
  if (!socials) return null;
  return (
    <>
      <div className="flex justify-center lg:flex-wrap">
        {socials.map((social: SocialMediaLink) => {
          return (
            <div className="m-3 hover:text-once-700" key={social.uuid}>
              <div className="space-x-1">
                <Suspense
                  fallback={
                    <span className="inline-block h-6 w-6 rounded-full bg-gray-200 align-bottom" />
                  }
                >
                  <SocialIcon
                    style={{ verticalAlign: 'bottom', width: '24px', height: '24px' }}
                    url={`${social.url}`}
                    aria-label={social.title}
                  />
                </Suspense>
                <a className="align-sub" href={`${social.url}`} aria-label={social.url}>
                  <p className="hidden align-bottom text-xl lg:inline">{social.title}</p>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

export default SocialMedias;
