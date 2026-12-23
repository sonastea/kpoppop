import { lazy, Suspense, useState } from 'react';
import { isVideo } from 'utils/meme';

const MediaLightbox = lazy(() => import('components/MediaLightbox'));

type MemeLazyImageProps = {
  id: number;
  src: string;
  title: string;
  alt: string;
  visibleByDefault: boolean;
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
        <video
          key={title}
          className="aspect-square w-full rounded-md object-cover sm:aspect-auto sm:max-h-96"
          autoPlay
          controls
          muted
          loop
          src={src}
        />
      ) : (
        <picture className="grid w-full" data-image-id={id}>
          <source media="(max-width: 639px)" srcSet={`${src}?tr=w-336`} />
          {/* `loading` only works when it's set before `src` */}
          <img
            loading={visibleByDefault ? 'eager' : 'lazy'}
            fetchPriority={visibleByDefault ? 'high' : 'auto'}
            className="mt-2 flex h-64 max-h-64 w-full rounded-md object-cover sm:h-96 sm:max-h-96
              sm:w-[672px]"
            src={`${src}?tr=w-640`}
            alt={alt}
          />
        </picture>
      )}
    </button>
  );
};

export default MemeLazyImage;
