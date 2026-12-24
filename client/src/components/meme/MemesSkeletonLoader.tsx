import { cardClassName } from 'components/styles';

const MemeSkeleton = () => (
  <li
    className={`${cardClassName} w-full animate-pulse py-4 max-sm:rounded-none max-sm:border-x-0`}
  >
    <div className="flex h-10 items-center gap-2 px-4">
      <div className="size-9 rounded-full bg-raised" />
      <div className="h-4 w-1/4 rounded-full bg-raised" />
      <div className="h-4 w-1/6 rounded-full bg-raised" />
    </div>
    <div className="mx-4 mt-2 mb-3 h-6 w-1/2 rounded-full bg-raised" />
    <div className="sm:px-4">
      <div className="h-80 bg-raised sm:h-120 sm:rounded-xl" />
    </div>
    <div className="flex gap-2 px-4 pt-3">
      <div className="h-9 w-16 rounded-full bg-raised" />
      <div className="h-9 w-16 rounded-full bg-raised" />
    </div>
  </li>
);

const MemesSkeletonLoader = () => Array.from({ length: 4 }, (_, i) => <MemeSkeleton key={i} />);

export default MemesSkeletonLoader;
