const MemeSkeleton = () => (
  <li className="w-full border-b bg-page px-4 pt-4 pb-3">
    <div className="animate-pulse">
      <div className="flex h-10 items-center gap-3">
        <div className="size-10 rounded-full bg-skeleton" />
        <div className="h-4 w-1/4 rounded-full bg-skeleton" />
        <div className="h-4 w-1/6 rounded-full bg-skeleton" />
      </div>
      <div className="sm:pl-13">
        <div className="mb-3 h-6 w-1/2 rounded-full bg-skeleton max-sm:mt-2" />
        <div className="h-80 rounded-photocard bg-skeleton sm:h-120" />
        <div className="mt-2 flex h-10 items-center gap-6">
          <div className="h-5 w-12 rounded-full bg-skeleton" />
          <div className="h-5 w-12 rounded-full bg-skeleton" />
        </div>
      </div>
    </div>
  </li>
);

const MemesSkeletonLoader = () => Array.from({ length: 4 }, (_, i) => <MemeSkeleton key={i} />);

export default MemesSkeletonLoader;
