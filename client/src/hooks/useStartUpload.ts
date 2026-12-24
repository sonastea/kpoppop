import useUploadMeme from 'components/meme/hooks/useUploadMeme';
import { useAuth } from 'contexts/AuthContext';
import { useLocation, useNavigate } from 'react-router';
import useLoginPrompt from './useLoginPrompt';

/** Opens the upload window from any page, or asks guests to log in first. */
const useStartUpload = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const setShowUploadMeme = useUploadMeme((state) => state.setShowUploadMeme);
  const askToLogIn = useLoginPrompt((state) => state.ask);

  return () => {
    if (!user) {
      askToLogIn({ title: 'Log in to upload a meme', returnTo: '/?upload' });
      return;
    }
    // The form is a part of the home page
    if (pathname !== '/' && pathname !== '/memes') navigate('/');
    setShowUploadMeme(true);
  };
};

export default useStartUpload;
