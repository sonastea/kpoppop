import { headingClassName } from 'components/styles';
import { useLocation } from 'react-router';
import { FormPage } from './FormParts';
import LoginForm from './LoginForm';

const Login = () => {
  // Set by the link that led here. It can't come from the URL, where it could be any site.
  const { state } = useLocation();

  return (
    <FormPage>
      <h1 className={`${headingClassName} mb-5 text-center`}>Log in to kpoppop</h1>
      <LoginForm returnTo={state?.returnTo} />
    </FormPage>
  );
};

export default Login;
