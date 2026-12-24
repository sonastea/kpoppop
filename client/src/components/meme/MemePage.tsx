import ScrollToTopButton from 'components/button/ScrollToTopButton';
import Crowd from 'components/Crowd';
import useMediaQuery from 'hooks/useMediaQuery';
import { useMemeThumbnails } from 'hooks/useMemeThumbnails';
import useStartUpload from 'hooks/useStartUpload';
import { useState } from 'react';
import { useLocation } from 'react-router';
import HomeSidebar from './HomeSidebar';
import Memes from './Memes';
import PopularMemes from './PopularMemes';

const MemePage = () => {
  // Phones shouldn't download what is on the sides
  const isWide = useMediaQuery('(min-width: 1024px)');
  const isWidest = useMediaQuery('(min-width: 1280px)');
  useMemeThumbnails();
  const upload = useStartUpload();
  const { key } = useLocation();
  const [removed, setRemoved] = useState<number[]>([]);

  return (
    <>
      <Crowd className="hidden md:block" />
      <div
        className="relative grid grid-cols-[minmax(0,42rem)] justify-center gap-7
          lg:grid-cols-[minmax(0,42rem)_16rem] lg:px-4 lg:pt-4
          xl:grid-cols-[17rem_minmax(0,42rem)_17rem] 2xl:grid-cols-[18rem_42rem_18rem] 2xl:gap-12"
      >
        {isWidest && <HomeSidebar />}
        <div className="min-w-0">
          <h1 className="sr-only">Kpop memes</h1>
          <Memes
            onRemoved={(id) => setRemoved((ids) => [...ids, id])}
            onUpload={upload}
            visit={key}
          />
        </div>
        {isWide && <PopularMemes removed={removed} />}
      </div>
      <ScrollToTopButton />
    </>
  );
};

export default MemePage;
