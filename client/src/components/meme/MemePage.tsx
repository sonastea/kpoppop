import ScrollToTopButton from 'components/button/ScrollToTopButton';
import Crowd from 'components/Crowd';
import useMediaQuery from 'hooks/useMediaQuery';
import { useMemeThumbnails } from 'hooks/useMemeThumbnails';
import useStartUpload from 'hooks/useStartUpload';
import { useState } from 'react';
import { useLocation } from 'react-router';
import Composer from './Composer';
import HomeAside from './HomeAside';
import Memes from './Memes';

const MemePage = () => {
  // Phones shouldn't download what is on the side
  const isWide = useMediaQuery('(min-width: 1024px)');
  useMemeThumbnails();
  const upload = useStartUpload();
  const { key } = useLocation();
  const [removed, setRemoved] = useState<number[]>([]);

  return (
    <>
      {/* The posts are in front of it, so it only shows next to them, and once they end */}
      {/* The photocards need all of the space on a low screen */}
      <Crowd className="[@media(max-height:36rem)]:hidden" />
      <div
        className="relative grid min-h-screen-mobile lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-7
          lg:pr-5 xl:grid-cols-[minmax(0,40rem)_21rem] xl:justify-between"
      >
        <div className="min-w-0 md:border-r">
          <h1 className="sr-only">Kpop memes</h1>
          <Composer onUpload={upload} />
          <Memes
            onRemoved={(id) => setRemoved((ids) => [...ids, id])}
            onUpload={upload}
            visit={key}
          />
        </div>
        {isWide && <HomeAside removed={removed} />}
      </div>
      <ScrollToTopButton />
    </>
  );
};

export default MemePage;
