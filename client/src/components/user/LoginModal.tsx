import Modal from 'components/Modal';
import useLoginPrompt from 'hooks/useLoginPrompt';
import { useState } from 'react';
import { useLocation } from 'react-router';
import LoginForm from './LoginForm';

/** Mounted for as long as a guest tries to do something that needs an account. */
const LoginModal = () => {
  const { prompt, ask } = useLoginPrompt();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(true);
  if (!prompt) return null;

  return (
    <Modal
      sheet
      open={open}
      onClose={() => setOpen(false)}
      afterClose={() => ask(null)}
      title={prompt.title}
    >
      <LoginForm returnTo={prompt.returnTo ?? pathname} />
    </Modal>
  );
};

export default LoginModal;
