import { faImage } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { smoothly } from 'utils/motion';
import { isVideo, knownRatio, mediaRatio, resized, videoPoster } from 'utils/meme';

const MediaLightbox = lazy(() => import('components/MediaLightbox'));

type MemeLazyImageProps = {
  id: number;
  src: string;
  title: string;
  alt: string;
  visibleByDefault: boolean;
  /** On its own page, where it can be almost as high as the screen. */
  fitHeight?: boolean;
  /** Its width compared to its height, when that is known before it has downloaded. */
  ratio?: number;
};

/** Its width compared to its height, for what is in the feed. */
const NARROWEST = 0.5;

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
  ratio: givenRatio,
}: MemeLazyImageProps) => {
  const [foundRatio, setRatio] = useState(() => knownRatio(src));
  const ratio = givenRatio ?? foundRatio;
  const frame = useRef<HTMLElement>(null);
  // It's either a div or a button
  const frameRef = (element: HTMLElement | null) => {
    frame.current = element;
  };
  // Undefined until it's opened, so that the lightbox isn't downloaded before then
  const [openLightbox, setOpenLightbox] = useState<boolean>();
  const [hasFailed, setFailed] = useState(false);

  useEffect(() => {
    // The page of a post already asked, and shows its comments below this by now
    if (ratio || fitHeight) return;
    let isCurrent = true;
    // Before somebody has scrolled to it, but not for the ones they may never get to
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        mediaRatio(src, 10000).then((ratio) => {
          if (isCurrent) setRatio(ratio);
        });
      },
      { rootMargin: '2000px' }
    );
    if (frame.current) observer.observe(frame.current);
    return () => {
      isCurrent = false;
      observer.disconnect();
    };
  }, [src]);

  const toggleLightbox = () => setOpenLightbox((open) => !open);
  const video = isVideo(src);
  const loading = visibleByDefault ? 'eager' : 'lazy';
  // Never cropped, because the text of a meme is often at the edge
  const mediaClassName =
    fitHeight && !ratio
      ? 'mx-auto max-h-(--highest) w-auto max-w-full'
      : 'h-full w-full object-contain';

  const frameClassName = `relative block w-full overflow-hidden rounded-photocard bg-card ${
    fitHeight
      ? '[--highest:60svh] lg:[--highest:calc(100dvh-3rem)]'
      : '[--highest:clamp(24rem,68svh,36rem)]'
  } ${ratio ? '' : fitHeight ? 'min-h-64' : 'h-80 sm:h-120'}`;
  // As large as it can be in its own shape. Something like a long screenshot would only be a stripe
  // in the feed, so that gets some space next to it.
  const shape = ratio && (fitHeight ? ratio : Math.max(ratio, NARROWEST));
  const style = shape
    ? { aspectRatio: shape, width: `min(100%, calc(var(--highest) * ${shape}))` }
    : undefined;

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
      <div ref={frameRef} className={frameClassName} style={style}>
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
        ref={frameRef}
        type="button"
        className={`${frameClassName} cursor-zoom-in! -outline-offset-2`}
        style={style}
        onClick={toggleLightbox}
        aria-label={alt}
        aria-haspopup="dialog"
      >
        <picture className="relative block h-full w-full" data-image-id={id}>
          <source media="(max-width: 639px)" srcSet={resized(src, 640)} />
          <img
            // `loading` only works when it's set before `src`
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
