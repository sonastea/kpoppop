const cards = Array.from({ length: Math.floor(Math.random() * 9) + 1 }, (_, index) => (
  <li key={index} className="mx-2 mb-4 flex rounded border bg-white p-4 shadow-xs md:mx-0">
    <div className="h-12 w-12 shrink-0 rounded-full bg-gray-300" />
    <div className="mx-2 flex-auto space-y-2">
      <div className="h-4 w-1/2 rounded-md bg-gray-300" />
      <div className="h-4 rounded-md bg-gray-300" />
    </div>
    <div className="flex basis-1/6 flex-col justify-between">
      <div className="h-4 rounded-md bg-gray-300" />
      <div className="h-4 w-4 self-center rounded-full bg-gray-300" />
    </div>
  </li>
));

const UserCardSkeletonLoader = () => (
  <ul className="conversations-scroll-bar min-h-0 w-full overflow-auto md:mx-2 md:w-1/3">
    {cards}
  </ul>
);

export default UserCardSkeletonLoader;
