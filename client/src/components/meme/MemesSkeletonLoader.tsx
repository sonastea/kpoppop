const MemeSkeleton = () => (
  <li className="my-2 w-full max-w-5xl animate-pulse bg-white shadow-xs sm:max-w-2xl sm:rounded-md">
    <div className="mx-4 mt-4 mb-2 flex flex-wrap overflow-auto leading-normal md:text-xl">
      <div className="w-1/3 rounded-full bg-gray-200" />
      <div className="ml-2 w-1/6 rounded-full bg-gray-200" />
      <div className="ml-auto">&nbsp;</div>
    </div>
    <div className="mx-4 my-2 rounded-full bg-gray-200 text-sm md:text-lg">&nbsp;</div>
    <div className="mt-2 h-64 rounded bg-gray-200 md:h-96" />
    <div className="flex flex-wrap justify-center gap-x-4 py-2 md:py-4">
      <div className="h-4 w-4 rounded-full bg-gray-200 md:h-6 md:w-6" />
      <div className="h-4 w-4 rounded-full bg-gray-200 md:h-6 md:w-6" />
    </div>
  </li>
);

const MemesSkeletonLoader = () => Array.from({ length: 9 }, (_, i) => <MemeSkeleton key={i} />);

export default MemesSkeletonLoader;
