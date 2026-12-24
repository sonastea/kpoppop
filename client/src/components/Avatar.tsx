import { SyntheticEvent } from 'react';
import { isDataUrl, resized } from 'utils/meme';

export const DEFAULT_PHOTO = '/images/default_photo_white_200x200.png';

/** Swaps an image that failed to load for its default. */
export const showDefault = (e: SyntheticEvent<HTMLImageElement>, defaultSrc: string) => {
  // Setting it again when the default is what failed would never stop
  if (e.currentTarget.getAttribute('src') !== defaultSrc) e.currentTarget.src = defaultSrc;
};

type AvatarProps = { photo?: string | null; alt: string; className?: string };

const Avatar = ({
  photo,
  alt,
  className = 'h-12 w-12 rounded-full bg-tint object-cover',
}: AvatarProps) => (
  <picture>
    {photo && !isDataUrl(photo) && (
      <source media="(max-width: 639px)" srcSet={resized(photo, 72, 72)} />
    )}
    <img
      // `loading` only works when it's set before `src`
      loading="lazy"
      className={className}
      src={photo ? resized(photo, 150, 150) : DEFAULT_PHOTO}
      alt={alt}
      onError={(e) => showDefault(e, DEFAULT_PHOTO)}
    />
  </picture>
);

export default Avatar;
