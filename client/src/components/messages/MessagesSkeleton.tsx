import { headingClassName } from 'components/styles';

export const pageClassName = 'flex h-screen-mobile w-full overflow-x-clip md:border-r';

/** Above the list. */
export const listHeaderClassName = 'flex h-16 shrink-0 items-center justify-between border-b px-4';
/** On the left of the conversation. Phones show either one. */
export const listClassName = 'w-full flex-col md:w-80 md:shrink-0 md:border-r xl:w-88';

/** Has the same layout as the inbox, so that nothing moves when that takes its place. */
const MessagesSkeleton = () => (
  <div className={pageClassName} aria-busy>
    <div className={`${listClassName} flex`}>
      <div className={listHeaderClassName}>
        <div>
          <h1 className={headingClassName}>Messages</h1>
          {/* The setting for read receipts */}
          <div className="h-5" />
        </div>
      </div>
      <ul className="min-h-0 w-full animate-pulse overflow-hidden">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="flex gap-3 border-b px-4 py-3">
            <div className="h-12 w-12 shrink-0 rounded-full bg-skeleton" />
            <div className="flex-auto space-y-2 py-1">
              <div className="h-4 w-1/2 rounded-full bg-skeleton" />
              <div className="h-4 rounded-full bg-skeleton" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

export default MessagesSkeleton;
