import Icon from 'components/Icon';
import { IconAlertTriangle, IconChevronDown, IconSend2, IconTrash } from 'components/icons';
import PopoverMenu, { MenuItem } from 'components/PopoverMenu';
import { bubbleClassName, spacingClassName } from './bubble';
import DayDivider from './DayDivider';
import type { Pending } from './usePendingMessages';

type PendingMessageProps = {
  message: Pending;
  /** The same as those of a `Message`, so that nothing moves when that takes its place. */
  day?: string;
  isContinued: boolean;
  isLast: boolean;
  onRetry: (id: number) => void;
  onDiscard: (id: number) => void;
};

/** One of your messages that the server hasn't confirmed yet. */
const PendingMessage = (props: PendingMessageProps) => {
  const { message, day, isContinued, isLast, onRetry, onDiscard } = props;
  const { content, status } = message;
  const hasFailed = status === 'failed';

  return (
    <li
      className={`${spacingClassName(isLast)} flex flex-row-reverse flex-wrap wrap-anywhere
        whitespace-break-spaces`}
    >
      {day && <DayDivider>{day}</DayDivider>}
      <div
        className="flex max-w-[min(85%,34rem)] origin-bottom-right animate-bubble flex-col items-end
          pr-4"
      >
        <p className={bubbleClassName({ text: content, isMine: true, isContinued, hasFailed })}>
          <span className="sr-only">You: </span>
          {content}
        </p>
        {hasFailed ? (
          <div className={`mx-1 mt-1 ${isLast ? '' : 'mb-1'}`}>
            {/* Not the button, screen readers would also read what opens from it */}
            <p role="alert" className="sr-only">
              Unable to send your message
            </p>
            <PopoverMenu
              // Above it, nobody could see what they're about to delete
              placement="left-end"
              // Easier to hit than it looks
              buttonClassName="group relative flex items-center gap-1 rounded-full text-xs
                font-semibold text-error after:absolute after:-inset-x-2 after:-inset-y-1.5"
              button={
                <>
                  <Icon className="text-sm" icon={IconAlertTriangle} />
                  Unable to send
                  <Icon
                    className="transition-[rotate] duration-200 ease-out
                      group-aria-expanded:rotate-180 motion-reduce:transition-none"
                    icon={IconChevronDown}
                  />
                </>
              }
            >
              <MenuItem icon={<Icon icon={IconSend2} />} onClick={() => onRetry(message.id)}>
                Send again
              </MenuItem>
              <MenuItem
                className="text-error"
                icon={<Icon icon={IconTrash} />}
                onClick={() => onDiscard(message.id)}
              >
                Delete
              </MenuItem>
            </PopoverMenu>
          </div>
        ) : (
          isLast && (
            // Most are sent before anybody could read this
            <p className="mx-1 mt-1 animate-fade text-xs text-muted [animation-delay:700ms]">
              Sending…
            </p>
          )
        )}
      </div>
    </li>
  );
};

export default PendingMessage;
