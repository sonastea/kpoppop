import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { Card } from './EditProfileParts';
import { setShowSeen } from './UserAPI';

/** Saves right away, and goes back when that doesn't work. */
const SeenSetting = ({ initial }: { initial: boolean }) => {
  const [isOn, setOn] = useState(initial);
  const [isSaving, setSaving] = useState(false);

  const toggle = async () => {
    if (isSaving) return;
    setOn(!isOn);
    setSaving(true);
    const response = await setShowSeen(!isOn).catch(() => undefined);
    setSaving(false);
    if (response?.success) return;
    setOn(isOn);
    toast.error('Unable to save this setting. Please try again.');
  };

  return (
    <Card title="Messages" description="Saved right away.">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-labelledby="show-seen"
        aria-describedby="show-seen-hint"
        className="group flex w-full items-center justify-between gap-4 rounded-photocard text-left"
        onClick={toggle}
      >
        <span className="min-w-0">
          <span id="show-seen" className="block font-semibold">
            Show when messages are seen
          </span>
          <span id="show-seen-hint" className="block text-sm text-muted">
            When it’s off, others can’t tell if you’ve seen their messages, and you can’t tell if
            they’ve seen yours.
          </span>
        </span>
        <span
          className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5
            transition-colors duration-150 ${
              isOn ? 'border-primary bg-primary' : 'border-edge bg-raised group-hover:bg-line'
            }`}
        >
          <span
            className={`size-5 rounded-full transition-[translate,background-color] duration-150
              ease-out ${isOn ? 'translate-x-5 bg-on-primary' : 'bg-muted'}`}
          />
        </span>
      </button>
    </Card>
  );
};

export default SeenSetting;
