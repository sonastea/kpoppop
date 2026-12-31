import { useLocation, useSearchParams } from 'react-router';
import { FormPage } from './FormParts';
import LoginForm from './LoginForm';

const Login = () => {
  // Set by the link that led here. It can't come from the URL, where it could be any site.
  const { state } = useLocation();
  // The API leads here when it couldn't ask Discord who they are
  const [params] = useSearchParams();
  const hasDiscordFailed = params.get('error') === 'discord';

  return (
    <FormPage
      title="Log in"
      text={hasDiscordFailed && 'Unable to log in with Discord. Please try again in a moment.'}
    >
      <LoginForm returnTo={state?.returnTo} />
    </FormPage>
  );
};

export default Login;
