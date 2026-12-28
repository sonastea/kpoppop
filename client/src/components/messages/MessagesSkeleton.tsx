import { headingClassName } from 'components/styles';

export const pageClassName = 'flex h-screen-mobile w-full flex-col overflow-x-clip md:border-x';

/** Above the list and the conversation. */
export const pageHeaderClassName = 'flex h-16 shrink-0 items-center gap-2 border-b px-4';
/** On the left of the conversation. Phones show either one. */
export const listClassName = 'w-full flex-col md:w-80 md:shrink-0 md:border-r';

/** Takes the place of a conversation until one is opened. Phones only show the list. */
export const NoConversation = ({ text }: { text?: string }) => (
  <div className="hidden flex-1 p-8 md:block">
    {text && (
      <>
        <p className={headingClassName}>On standby</p>
        <p className="mt-1 text-muted">{text}</p>
      </>
    )}
  </div>
);

/** Has the same layout as the inbox, so that nothing moves when that takes its place. */
const MessagesSkeleton = () => (
  <div className={pageClassName} aria-busy>
    <div className={pageHeaderClassName}>
      <h1 className={headingClassName}>Messages</h1>
    </div>
    <div className="flex min-h-0 flex-1">
      <div className={`${listClassName} flex`}>
        <ul className="min-h-0 w-full animate-pulse overflow-hidden">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="flex gap-3 border-b px-4 py-3">
              <div className="h-12 w-12 shrink-0 rounded-full bg-raised" />
              <div className="flex-auto space-y-2 py-1">
                <div className="h-4 w-1/2 rounded-full bg-raised" />
                <div className="h-4 rounded-full bg-raised" />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <NoConversation />
    </div>
  </div>
);

export default MessagesSkeleton;
