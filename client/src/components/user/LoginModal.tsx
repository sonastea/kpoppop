import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import { useEffect, useState } from 'react';
import LoginForm from './LoginForm';

const DELAY = 60000;

/** Asks to log in after a minute, unless it was dismissed the last time. */
const LoginModal = () => {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem('notifiedUserToLogin') === 'true'
  );
  const { user } = useAuth();

  useEffect(() => {
    if (!user) localStorage.removeItem('notifiedUserToLogin');

    const timer = setTimeout(() => setVisible(true), DELAY);
    return () => clearTimeout(timer);
  }, []);

  const dismiss = () => {
    setDismissed(true);
    localStorage.setItem('notifiedUserToLogin', 'true');
  };

  if (dismissed) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex min-h-screen w-full items-center justify-center
        bg-black/10 backdrop-blur-xs ${visible ? '' : 'hidden'}`}
      onClick={dismiss}
    >
      <div className="relative" onClick={(e) => e.stopPropagation()}>
        <FontAwesomeIcon
          className="absolute top-0 right-0 m-2 cursor-pointer px-[4px] py-[2.5px]
            hover:rounded-full hover:bg-slate-200"
          icon={faXmark}
          onClick={dismiss}
        />
        <LoginForm className="" />
      </div>
    </div>
  );
};

export default LoginModal;
