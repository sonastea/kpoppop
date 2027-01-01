import Icon from 'components/Icon';
import { IconChevronDown } from 'components/icons';
import PopoverMenu from 'components/PopoverMenu';
import SeenPoster from 'components/user/SeenPoster';
import SeenSwitch from 'components/user/SeenSwitch';
import { fetchUserSettings } from 'components/user/UserAPI';
import useShowSeen from 'components/user/useShowSeen';
import { useEffect, useState } from 'react';

type SeenMenuProps = {
  /** What was seen is different now, which only the chat server knows. */
  onSaved: (isOn: boolean) => void;
};

// Easier to hit than it looks
const className =
  'relative flex h-5 items-center gap-1 rounded-full text-xs font-semibold text-muted ' +
  'transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-1.5 hover:text-ink';

const Menu = ({ initial, onSaved }: SeenMenuProps & { initial: boolean }) => {
  const { isOn, isSaving, toggle } = useShowSeen(initial, onSaved);
  // Only says so once it's true, somebody can open a conversation because of it
  const isSaved = isSaving ? !isOn : isOn;

  return (
    <PopoverMenu
      staysOpen
      placement="bottom-start"
      buttonClassName={`group ${className} aria-expanded:text-ink`}
      button={
        <>
          Read receipts {isSaved ? 'on' : 'off'}
          <Icon
            className="transition-[rotate] duration-200 ease-out group-aria-expanded:rotate-180
              motion-reduce:transition-none"
            icon={IconChevronDown}
          />
        </>
      }
    >
      <div className="w-72 max-w-full space-y-3 p-2">
        <SeenPoster isOn={isOn} />
        <SeenSwitch isOn={isOn} isSaving={isSaving} onToggle={toggle} />
        <p className="border-t pt-2 text-xs font-normal text-muted">
          This is for all of your conversations.
        </p>
      </div>
    </PopoverMenu>
  );
};

/** The same setting as on the page to edit your profile. It's for every conversation. */
const SeenMenu = ({ onSaved }: SeenMenuProps) => {
  const [initial, setInitial] = useState<boolean>();
  const [hasFailed, setFailed] = useState(false);

  useEffect(() => {
    fetchUserSettings().then(
      (settings) => setInitial(settings?.showSeen),
      () => setFailed(true)
    );
  }, []);

  // There is still the page with all of the settings
  if (hasFailed)
    return (
      <a className={className} href="/profile/settings">
        Read receipts
      </a>
    );
  // Keeps its space while loading. The API can also be older than this page.
  if (initial === undefined) return <div className="h-5" />;
  return <Menu initial={initial} onSaved={onSaved} />;
};

export default SeenMenu;
