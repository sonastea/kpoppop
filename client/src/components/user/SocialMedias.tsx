import Icon, { type IconType } from 'components/Icon';
import {
  IconBrandApple,
  IconBrandBluesky,
  IconBrandDeviantart,
  IconBrandDiscord,
  IconBrandFacebook,
  IconBrandGithub,
  IconBrandInstagram,
  IconBrandKakaoTalk,
  IconBrandLine,
  IconBrandLinkedin,
  IconBrandLinktree,
  IconBrandMastodon,
  IconBrandPatreon,
  IconBrandPinterest,
  IconBrandReddit,
  IconBrandSnapchat,
  IconBrandSoundcloud,
  IconBrandSpotify,
  IconBrandTelegram,
  IconBrandThreads,
  IconBrandTiktok,
  IconBrandTumblr,
  IconBrandTwitch,
  IconBrandVk,
  IconBrandWeibo,
  IconBrandWhatsapp,
  IconBrandX,
  IconBrandYoutube,
  IconLink,
} from 'components/icons';

/** By the end of the host, so that `m.youtube.com` is there too. */
const NETWORKS: Record<string, IconType> = {
  'x.com': IconBrandX,
  'twitter.com': IconBrandX,
  'instagram.com': IconBrandInstagram,
  'tiktok.com': IconBrandTiktok,
  'youtube.com': IconBrandYoutube,
  'youtu.be': IconBrandYoutube,
  'facebook.com': IconBrandFacebook,
  'fb.com': IconBrandFacebook,
  'discord.gg': IconBrandDiscord,
  'discord.com': IconBrandDiscord,
  'spotify.com': IconBrandSpotify,
  'twitch.tv': IconBrandTwitch,
  'reddit.com': IconBrandReddit,
  'tumblr.com': IconBrandTumblr,
  'pinterest.com': IconBrandPinterest,
  'pin.it': IconBrandPinterest,
  'github.com': IconBrandGithub,
  'threads.net': IconBrandThreads,
  'threads.com': IconBrandThreads,
  'bsky.app': IconBrandBluesky,
  'soundcloud.com': IconBrandSoundcloud,
  'linktr.ee': IconBrandLinktree,
  'kakao.com': IconBrandKakaoTalk,
  'snapchat.com': IconBrandSnapchat,
  't.me': IconBrandTelegram,
  'whatsapp.com': IconBrandWhatsapp,
  'wa.me': IconBrandWhatsapp,
  'linkedin.com': IconBrandLinkedin,
  'patreon.com': IconBrandPatreon,
  'mastodon.social': IconBrandMastodon,
  'weibo.com': IconBrandWeibo,
  'line.me': IconBrandLine,
  'deviantart.com': IconBrandDeviantart,
  'music.apple.com': IconBrandApple,
  'vk.com': IconBrandVk,
};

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

/** The logo of the network, when it's a well-known one. */
const iconOf = (url: string) => {
  const host = `.${hostOf(url)}`;
  const network = Object.keys(NETWORKS).find((network) => host.endsWith(`.${network}`));
  return network ? NETWORKS[network] : IconLink;
};

const SocialMedias = ({ socialMedias: socials }: SocialMediasProps) => {
  if (!socials?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Links">
      {socials.map(({ uuid, title, url }) => (
        <li key={uuid} className="min-w-0">
          <a
            href={url}
            className="flex h-9 items-center gap-2 rounded-full bg-raised pr-4 pl-3 text-sm
              font-semibold transition-[background-color,color,scale] duration-150 ease-out
              hover:bg-tint hover:text-accent motion-safe:active:scale-[0.97]"
          >
            <Icon className="text-base" icon={iconOf(url)} />
            <span className="max-w-48 truncate">{title || hostOf(url)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
};

export default SocialMedias;
