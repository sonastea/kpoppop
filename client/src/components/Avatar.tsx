import { useState } from 'react';
import { isDataUrl, resized } from 'utils/meme';

type AvatarProps = {
  photo?: string | null;
  /** The first letter of this is shown when there is no photo, or when it fails to load. */
  username: string;
  alt: string;
  className?: string;
  /** For the one on a profile, the others are at most 64px. */
  large?: boolean;
};

const Avatar = ({
  photo,
  username,
  alt,
  className = 'h-12 w-12 rounded-full bg-tint object-cover',
  large,
}: AvatarProps) => {
  const [failed, setFailed] = useState<string>();

  if (!photo || photo === failed) {
    return (
      // An SVG, so that the letter gets as large as the photo would be
      <svg
        viewBox="0 0 100 100"
        // Photos keep their size by themselves next to a long name
        className={`shrink-0 ${className}`}
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      >
        <text
          x="50"
          y="50"
          dy="0.35em"
          textAnchor="middle"
          className="fill-accent font-display text-[50px]"
        >
          {Array.from(username)[0]?.toUpperCase()}
        </text>
      </svg>
    );
  }

  const small = resized(photo, 150, 150);

  return (
    <picture>
      {!large && !isDataUrl(photo) && (
        <source media="(max-width: 639px)" srcSet={`${resized(photo, 72, 72)} 2x, ${small} 3x`} />
      )}
      <img
        // `loading` only works when it's set before `src`
        loading="lazy"
        className={className}
        src={large ? resized(photo, 300, 300) : small}
        alt={alt}
        onError={() => setFailed(photo)}
      />
    </picture>
  );
};

export default Avatar;
