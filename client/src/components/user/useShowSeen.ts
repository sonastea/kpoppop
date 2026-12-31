import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { setShowSeen } from './UserAPI';

/** Saves right away, and goes back when that doesn't work. */
const useShowSeen = (initial: boolean, onSaved?: (isOn: boolean) => void) => {
  const [isOn, setOn] = useState(initial);
  const [isSaving, setSaving] = useState(false);

  const toggle = async () => {
    if (isSaving) return;
    setOn(!isOn);
    setSaving(true);
    const response = await setShowSeen(!isOn).catch(() => undefined);
    setSaving(false);
    if (response?.success) {
      onSaved?.(!isOn);
      return;
    }
    setOn(isOn);
    toast.error('Unable to save this setting. Please try again.');
  };

  return { isOn, isSaving, toggle };
};

export default useShowSeen;
