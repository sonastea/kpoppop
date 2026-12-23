import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { isVideo, resized, videoPoster } from 'utils/meme';

const MediaLightbox = lazy(() => import('components/MediaLightbox'));

type MemeLazyImageProps = {
  id: number;
  src: string;
  title: string;
  alt: string;
  visibleByDefault: boolean;
};

/** Only downloads once it's almost on screen, which `video` can't do on its own. */
const LazyVideo = ({ src, eager }: { src: string; eager: boolean }) => {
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
      className="aspect-square w-full rounded-md object-cover sm:aspect-auto sm:max-h-96"
      autoPlay
      controls
      muted
      loop
      poster={isNear ? videoPoster(src) : undefined}
      src={isNear ? src : undefined}
    />
  );
};

const MemeLazyImage = ({ id, src, title, alt, visibleByDefault }: MemeLazyImageProps) => {
  // Undefined until it's opened, so that the lightbox isn't downloaded before then
  const [openLightbox, setOpenLightbox] = useState<boolean>();
  const toggleLightbox = () => setOpenLightbox((open) => !open);
  const video = isVideo(src);

  return (
    <button className="mx-4 w-full" onClick={toggleLightbox} aria-label={alt}>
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
        <LazyVideo key={title} src={src} eager={visibleByDefault} />
      ) : (
        <picture className="grid w-full" data-image-id={id}>
          <source media="(max-width: 639px)" srcSet={resized(src, 336)} />
          {/* `loading` only works when it's set before `src` */}
          <img
            loading={visibleByDefault ? 'eager' : 'lazy'}
            fetchPriority={visibleByDefault ? 'high' : 'auto'}
            className="mt-2 flex h-64 max-h-64 w-full rounded-md object-cover sm:h-96 sm:max-h-96
              sm:w-[672px]"
            src={resized(src, 640)}
            alt={alt}
          />
        </picture>
      )}
    </button>
  );
};

export default MemeLazyImage;
