import Ellipsis from 'components/Ellipsis';
import Icon from 'components/Icon';
import { IconCheck, IconRefresh, IconWifiOff } from 'components/icons';
import IconSwap from 'components/IconSwap';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { focusMessageBox } from 'utils/focus';

type ConnectionBarProps = {
  /** It failed often enough to say so. */
  isOffline: boolean;
  isLive: boolean;
  /** Whether it still tries by itself, which it doesn't forever. */
  isTrying: boolean;
  onRetry: () => void;
};

/** How long it says that it works again, in milliseconds. */
const CONNECTED_FOR = 2000;

const RetryButton = ({ onRetry }: Pick<ConnectionBarProps, 'onRetry'>) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [turns, setTurns] = useState(0);

  // It goes away once it works, also when somebody only got to it with the keyboard
  useLayoutEffect(() => {
    const button = ref.current;
    return () => {
      if (document.activeElement === button) focusMessageBox();
    };
  }, []);

  return (
    <button
      ref={ref}
      type="button"
      // Easier to hit than it looks
      className="relative ml-1 flex min-h-7 items-center gap-1 rounded-full bg-notice-fill px-3
        outline-current transition-[background-color,scale] duration-150 ease-out after:absolute
        after:inset-x-0 after:-inset-y-1.5 hover:bg-notice-hover motion-safe:active:scale-[0.97]"
      // Leaves the focus in the message somebody is writing
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setTurns((turns) => turns + 1);
        onRetry();
      }}
    >
      {/* Turns for each time, as an attempt can fail before anybody sees it */}
      <span
        className="grid transition-[rotate] duration-500 ease-out motion-reduce:transition-none"
        style={{ rotate: `${turns * 360}deg` }}
      >
        <Icon icon={IconRefresh} />
      </span>
      Try again
    </button>
  );
};

/** Above the messages while they don't keep up with the chat server, and shortly after that. */
const ConnectionBar = ({ isOffline, isLive, isTrying, onRetry }: ConnectionBarProps) => {
  const [wasOffline, setWasOffline] = useState(isOffline);
  const [isBack, setBack] = useState(false);
  if (wasOffline !== isOffline) {
    setWasOffline(isOffline);
    setBack(!isOffline);
  }

  useEffect(() => {
    if (!isBack) return;
    const timer = setTimeout(() => setBack(false), CONNECTED_FOR);
    return () => clearTimeout(timer);
  }, [isBack]);

  // It can be lost again by then, before it failed often enough to say so
  const isVisible = isOffline || (isBack && isLive);

  return (
    <div
      inert={!isVisible}
      className={`grid shrink-0 transition-[grid-template-rows,opacity] duration-200 ease-out
        motion-reduce:transition-[opacity]
        ${isVisible ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`}
    >
      <div className="min-h-0 overflow-hidden">
        {/* Its colors change at once, the text would be hard to read halfway */}
        <div
          className={`flex h-10 items-center justify-center gap-2 border-b px-4 text-sm
            font-semibold ${
              isOffline
                ? 'border-notice-line bg-notice text-on-notice'
                : 'border-transparent bg-accent text-page'
            }`}
        >
          <IconSwap isOn={!isOffline} on={IconCheck} off={IconWifiOff} />
          {/* Another one when it changes, so that it fades in */}
          <span key={`${isOffline}-${isTrying}`} className="animate-fade">
            {!isOffline ? (
              'Connected again'
            ) : isTrying ? (
              <Ellipsis>Reconnecting</Ellipsis>
            ) : (
              'Not connected'
            )}
          </span>
          {isOffline && <RetryButton onRetry={onRetry} />}
        </div>
      </div>
    </div>
  );
};

export default ConnectionBar;
