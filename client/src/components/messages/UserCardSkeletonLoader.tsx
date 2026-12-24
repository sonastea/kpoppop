import { cardClassName } from 'components/styles';

const UserCardSkeletonLoader = () => (
  <ul className="min-h-0 w-full animate-pulse space-y-2 overflow-hidden md:w-1/3">
    {Array.from({ length: 6 }, (_, index) => (
      <li key={index} className={`${cardClassName} flex gap-3 p-3`}>
        <div className="h-12 w-12 shrink-0 rounded-full bg-raised" />
        <div className="flex-auto space-y-2 py-1">
          <div className="h-4 w-1/2 rounded-full bg-raised" />
          <div className="h-4 rounded-full bg-raised" />
        </div>
      </li>
    ))}
  </ul>
);

export default UserCardSkeletonLoader;
