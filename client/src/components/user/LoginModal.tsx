import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { cardClassName } from 'components/styles';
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
        bg-black/50 p-3 backdrop-blur-xs ${visible ? '' : 'hidden'}`}
      onClick={dismiss}
    >
      <div
        className={`${cardClassName} relative w-full max-w-md p-6 sm:p-8`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          className="absolute top-2 right-2 grid h-10 w-10 place-items-center rounded-full
            hover:bg-raised"
          onClick={dismiss}
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
        <LoginForm />
      </div>
    </div>
  );
};

export default LoginModal;
