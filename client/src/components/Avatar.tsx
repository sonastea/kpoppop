import { SyntheticEvent } from 'react';

export const DEFAULT_PHOTO = '/images/default_photo_white_200x200.png';

/** Swaps an image that failed to load for its default. */
export const showDefault = (e: SyntheticEvent<HTMLImageElement>, defaultSrc: string) => {
  // Setting it again when the default is what failed would never stop
  if (e.currentTarget.getAttribute('src') !== defaultSrc) e.currentTarget.src = defaultSrc;
};

type AvatarProps = { photo?: string | null; alt: string; className?: string };

const Avatar = ({ photo, alt, className = 'h-12 w-12 rounded-full' }: AvatarProps) => (
  <picture>
    {photo && <source media="(max-width: 639px)" srcSet={`${photo}?tr=w-72,h-72`} />}
    <img
      className={className}
      src={photo ? `${photo}?tr=w-150,h-150` : DEFAULT_PHOTO}
      alt={alt}
      onError={(e) => showDefault(e, DEFAULT_PHOTO)}
    />
  </picture>
);

export default Avatar;
