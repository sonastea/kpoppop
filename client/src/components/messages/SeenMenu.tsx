import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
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

const Menu = ({ initial, onSaved }: SeenMenuProps & { initial: boolean }) => {
  const { isOn, isSaving, toggle } = useShowSeen(initial, onSaved);
  // Only says so once it's true, somebody can open a conversation because of it
  const isSaved = isSaving ? !isOn : isOn;

  return (
    <PopoverMenu
      label={`Read receipts are ${isSaved ? 'on' : 'off'}`}
      icon={isSaved ? faEye : faEyeSlash}
      // In the middle of the list, instead of on top of what is next to it
      shiftRight={37}
      staysOpen
    >
      <div className="w-72 max-w-full space-y-3 p-2">
        <SeenPoster isOn={isOn} />
        <SeenSwitch isOn={isOn} isSaving={isSaving} onToggle={toggle} />
      </div>
    </PopoverMenu>
  );
};

/** The same setting as on the page to edit your profile. It's for every conversation. */
const SeenMenu = ({ onSaved }: SeenMenuProps) => {
  const [initial, setInitial] = useState<boolean>();

  useEffect(() => {
    // Without it there is still the page with all of the settings
    fetchUserSettings().then(
      (settings) => setInitial(settings?.showSeen),
      () => {}
    );
  }, []);

  // The API can be older than this page
  return initial === undefined ? null : <Menu initial={initial} onSaved={onSaved} />;
};

export default SeenMenu;
