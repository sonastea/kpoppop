import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { isVideo, resized, videoPoster } from 'utils/meme';

const MediaLightbox = lazy(() => import('components/MediaLightbox'));

type MemeLazyImageProps = {
  id: number;
  src: string;
  title: string;
  alt: string;
  visibleByDefault: boolean;
  /** On its own page it gets as high as it needs, posts in a list all have the same height. */
  fitHeight?: boolean;
};

/** Only downloads once it's almost on screen, which `video` can't do on its own. */
const LazyVideo = ({
  src,
  eager,
  className,
}: {
  src: string;
  eager: boolean;
  className: string;
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [isNear, setNear] = useState(eager);

  useEffect(() => {
    if (isNear) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setNear(true);
      },
      { rootMargin: '600px' }
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [isNear]);

  return (
    <video
      ref={ref}
      className={`relative ${className}`}
      autoPlay
      controls
      muted
      loop
      poster={isNear ? videoPoster(src) : undefined}
      src={isNear ? src : undefined}
    />
  );
};

const MemeLazyImage = ({
  id,
  src,
  title,
  alt,
  visibleByDefault,
  fitHeight,
}: MemeLazyImageProps) => {
  // Undefined until it's opened, so that the lightbox isn't downloaded before then
  const [openLightbox, setOpenLightbox] = useState<boolean>();
  const toggleLightbox = () => setOpenLightbox((open) => !open);
  const video = isVideo(src);
  const loading = visibleByDefault ? 'eager' : 'lazy';
  // Never cropped, because the text of a meme is often at the edge
  const mediaClassName = fitHeight
    ? 'mx-auto max-h-[70vh] w-auto max-w-full'
    : 'h-full w-full object-contain';

  return (
    <button
      className={`relative block w-full overflow-hidden bg-raised sm:rounded-xl
        ${fitHeight ? 'min-h-64' : 'h-80 sm:h-120'}`}
      onClick={toggleLightbox}
      aria-label={alt}
    >
      {openLightbox !== undefined && (
        <Suspense>
          <MediaLightbox
            open={openLightbox}
            close={toggleLightbox}
            src={src}
            alt={alt}
            isVideo={video}
          />
        </Suspense>
      )}
      {video ? (
        <LazyVideo key={title} src={src} eager={visibleByDefault} className={mediaClassName} />
      ) : (
        <>
          {/* Fills the space next to the image with its own colors. `loading` only works when it's
              set before `src`. */}
          <img
            loading={loading}
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl"
            src={resized(src, 32)}
            alt=""
            aria-hidden
          />
          <picture className="relative block h-full w-full" data-image-id={id}>
            <source media="(max-width: 639px)" srcSet={resized(src, 640)} />
            <img
              loading={loading}
              fetchPriority={visibleByDefault ? 'high' : 'auto'}
              className={mediaClassName}
              src={resized(src, fitHeight ? 960 : 640)}
              alt={alt}
            />
          </picture>
        </>
      )}
    </button>
  );
};

export default MemeLazyImage;
