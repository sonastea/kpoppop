import { useLocation } from 'react-router';
import { FormPage } from './FormParts';
import LoginForm from './LoginForm';

const Login = () => {
  // Set by the link that led here. It can't come from the URL, where it could be any site.
  const { state } = useLocation();

  return (
    <FormPage title="Log in">
      <LoginForm returnTo={state?.returnTo} />
    </FormPage>
  );
};

export default Login;
