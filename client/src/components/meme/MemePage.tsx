import ScrollToTopButton from 'components/button/ScrollToTopButton';
import Memes from './Memes';

const MemePage = () => {
  return (
    <div className="h-full bg-gray-200/60">
      <ScrollToTopButton />
      <Memes />
    </div>
  );
};

export default MemePage;
