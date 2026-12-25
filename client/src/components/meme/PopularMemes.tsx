import { faImage } from '@fortawesome/free-regular-svg-icons';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { headingClassName } from 'components/styles';
import { useEffect, useState } from 'react';
import { shortForm } from 'utils/format';
import { isVideo, memePath, resized, videoPoster } from 'utils/meme';
import { fetchPopularMemes } from './MemeAPI';

export type PopularMeme = { id: number; title: string; url: string; likes: number };

const Photocard = ({ meme: { id, title, url, likes } }: { meme: PopularMeme }) => {
  const [hasFailed, setFailed] = useState(false);
  const [hasLoaded, setLoaded] = useState(false);
  const image = isVideo(url) ? videoPoster(url) : resized(url, 320);

  return (
    <a className="block rounded-lg" href={memePath(id, title)} title={title}>
      {/* As big as a real one, which is 55 by 85 mm */}
      <div className="photocard relative aspect-55/85 overflow-hidden rounded-lg bg-raised">
        {image && !hasFailed ? (
          <img
            loading="lazy"
            className={`h-full w-full object-cover transition-opacity duration-200 ease-out
              ${hasLoaded ? '' : 'opacity-0'}`}
            src={image}
            alt={title}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        ) : (
          <div
            className="grid h-full place-content-center justify-items-center gap-2 p-2 text-center
              text-sm text-muted"
          >
            <FontAwesomeIcon className="text-2xl" icon={faImage} />
            <span className="line-clamp-3 wrap-anywhere">{title}</span>
          </div>
        )}
        <span
          className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-2 py-0.5 text-xs
            font-semibold text-white"
        >
          <FontAwesomeIcon icon={faHeart} className="mr-1 text-once" />
          {shortForm(likes)}
          <span className="sr-only"> likes</span>
        </span>
      </div>
    </a>
  );
};

/** On the right of the posts, when there is space for it. */
const PopularMemes = ({ removed = [] }: { removed?: number[] }) => {
  const [memes, setMemes] = useState<PopularMeme[]>();

  useEffect(() => {
    fetchPopularMemes().then(
      (memes) => setMemes(Array.isArray(memes) ? memes : []),
      // The posts already say so when the API can't be reached
      () => setMemes([])
    );
  }, []);

  const visible = memes?.filter(({ id }) => !removed.includes(id));
  if (visible?.length === 0) return null;

  return (
    <aside className="sticky top-20 self-start" aria-labelledby="popular" aria-busy={!memes}>
      <h2 id="popular" className={`${headingClassName} mb-3`}>
        Most liked
      </h2>
      {/* Shows fewer rows when they wouldn't fit on the screen */}
      <ul
        className="grid grid-cols-2 gap-3 [@media(max-height:580px)]:[&>:nth-child(n+3)]:hidden
          [@media(max-height:800px)]:[&>:nth-child(n+5)]:hidden"
      >
        {visible
          ? visible.map((meme) => (
              <li key={meme.id}>
                <Photocard meme={meme} />
              </li>
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="aspect-55/85 animate-pulse rounded-lg bg-raised" />
            ))}
      </ul>
    </aside>
  );
};

export default PopularMemes;
