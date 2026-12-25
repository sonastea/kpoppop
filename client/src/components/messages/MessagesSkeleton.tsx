import Lightstick from 'components/Lightstick';
import { cardClassName, headingClassName } from 'components/styles';

export const pageClassName =
  'mx-auto flex h-screen-mobile w-full max-w-6xl flex-col overflow-x-clip px-3 pt-2 pb-3 ' +
  'md:px-4 md:pb-4';

/** Takes the place of a conversation until one is opened. Phones only show the list. */
export const NoConversation = ({ text }: { text?: string }) => (
  <div
    className="hidden flex-1 place-content-center justify-items-center gap-4 rounded-2xl border-2
      border-dashed text-muted md:grid"
  >
    <Lightstick className="h-40 rotate-6" />
    <p className="min-h-6">{text}</p>
  </div>
);

/** Has the same layout as the inbox, so that nothing moves when that takes its place. */
const MessagesSkeleton = () => (
  <div className={pageClassName} aria-busy>
    <div className="flex h-12 shrink-0 items-center">
      <h1 className={headingClassName}>Messages</h1>
    </div>
    <div className="flex min-h-0 flex-1 gap-4">
      <div className="flex w-full flex-col md:w-1/3">
        <ul className="min-h-0 w-full animate-pulse space-y-2 overflow-hidden">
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
      </div>
      <NoConversation />
    </div>
  </div>
);

export default MessagesSkeleton;
