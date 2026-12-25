import { faImage } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { smoothly } from 'utils/motion';
import { isVideo, PREVIEW_WIDTH, resized, videoPoster } from 'utils/meme';

const MediaLightbox = lazy(() => import('components/MediaLightbox'));

type MemeLazyImageProps = {
  id: number;
  src: string;
  title: string;
  alt: string;
  visibleByDefault: boolean;
  /** On its own page it gets as high as it needs, posts in a list all have the same height. */
  fitHeight?: boolean;
  /** Its width compared to its height, when that is known before it has downloaded. */
  ratio?: number;
};

/** Only downloads once it's almost on screen, which `video` can't do on its own. */
const LazyVideo = ({
  id,
  src,
  label,
  eager,
  className,
  onError,
}: {
  id: number;
  src: string;
  label: string;
  eager: boolean;
  className: string;
  onError: () => void;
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
      data-image-id={id}
      aria-label={label}
      onError={onError}
      className={`relative ${className}`}
      // It has controls, for whoever doesn't want it to move by itself
      autoPlay={smoothly() === 'smooth'}
      controls
      muted
      // iPhones open it full screen otherwise, and don't play it by itself
      playsInline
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
  ratio,
}: MemeLazyImageProps) => {
  // Undefined until it's opened, so that the lightbox isn't downloaded before then
  const [openLightbox, setOpenLightbox] = useState<boolean>();
  const [hasFailed, setFailed] = useState(false);
  const toggleLightbox = () => setOpenLightbox((open) => !open);
  const video = isVideo(src);
  const loading = visibleByDefault ? 'eager' : 'lazy';
  // Never cropped, because the text of a meme is often at the edge
  const mediaClassName =
    fitHeight && !ratio
      ? 'mx-auto max-h-[55svh] w-auto max-w-full lg:max-h-[70vh]'
      : 'h-full w-full object-contain';

  // The card around it has round corners on its own page
  const frameClassName = `relative block w-full overflow-hidden bg-raised ${
    fitHeight
      ? ratio
        ? 'max-h-[55svh] lg:max-h-[70vh]'
        : 'min-h-64'
      : 'h-80 sm:h-120 sm:rounded-xl'
  }`;
  const style = { aspectRatio: fitHeight ? ratio : undefined };

  if (hasFailed) {
    return (
      <div
        className={`${frameClassName} grid place-content-center justify-items-center gap-2 p-4
          text-center text-muted`}
        style={style}
      >
        <FontAwesomeIcon className="text-3xl" icon={faImage} />
        <p>This {video ? 'video' : 'image'} won’t load</p>
      </div>
    );
  }

  // Not a button, because it has its own, like the one that fills the screen
  if (video) {
    return (
      <div className={frameClassName} style={style}>
        <LazyVideo
          key={title}
          id={id}
          src={src}
          label={alt}
          eager={visibleByDefault}
          className={mediaClassName}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`${frameClassName} cursor-zoom-in! -outline-offset-2`}
        style={style}
        onClick={toggleLightbox}
        aria-label={alt}
        aria-haspopup="dialog"
      >
        {/* Fills the space next to the image with its own colors. `loading` only works when it's
            set before `src`. */}
        <img
          loading={loading}
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl"
          src={resized(src, PREVIEW_WIDTH)}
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
            onError={() => setFailed(true)}
          />
        </picture>
      </button>
      {openLightbox !== undefined && (
        <Suspense>
          <MediaLightbox open={openLightbox} close={toggleLightbox} src={src} alt={alt} />
        </Suspense>
      )}
    </>
  );
};

export default MemeLazyImage;
