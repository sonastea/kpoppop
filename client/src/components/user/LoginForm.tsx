import { faCheck, faEye, faEyeSlash, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import DiscordLoginButton from 'components/button/DiscordLoginButton';
import { headingClassName } from 'components/styles';
import { LoginFormData, useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { Button, Field } from './FormParts';

/** `returnTo` is the page that opens after logging in. */
const LoginForm = ({ returnTo = '/' }: { returnTo?: string }) => {
  const {
    formState: { errors },
    register,
    handleSubmit,
    setError,
  } = useForm<LoginFormData>();
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const { login, updateUser } = useAuth();

  const loginHandler: SubmitHandler<LoginFormData> = async (data) => {
    if (!data.password || !data.username) return;
    setLoginSuccess(false);
    try {
      const response = await login(data);
      if (response.status === 401) {
        setError('password', { type: 'manual', message: 'Incorrect username or password.' });
      }
      // The password is right, but the account is banned
      if (response.status === 403) {
        const body = await response.json();
        setError('password', { type: 'manual', message: body?.message });
      }
      if (response.status === 201) {
        setLoginSuccess(true);
        setTimeout(() => setRedirecting(true), 500);
        setTimeout(() => (window.location.href = returnTo), 1000);
      }
      // Error responses have a body too, but it isn't a user
      if (response.ok) updateUser(await response.json());
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <form className="space-y-5" id="loginForm" onSubmit={handleSubmit(loginHandler)}>
      <h1 className={`${headingClassName} text-center`}>Login to kpoppop</h1>

      {/* The button is inline, so it only gets a margin from inside of a block */}
      <div>
        <DiscordLoginButton />
      </div>
      <p
        className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1
          before:bg-line after:h-px after:flex-1 after:bg-line"
      >
        or
      </p>

      <Field label="Username" type="text" autoComplete="username" {...register('username')} />
      <Field
        label="Password"
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      >
        <button
          type="button"
          className="grid h-10 w-10 place-items-center text-muted hover:text-ink"
          aria-label={showPassword ? 'Hide what you typed' : 'Show what you typed'}
          onClick={() => setShowPassword((toggle) => !toggle)}
        >
          <FontAwesomeIcon icon={showPassword ? faEye : faEyeSlash} />
        </button>
      </Field>

      <Button type="submit">
        {loginSuccess ? 'Login successful' : 'Login'}
        {loginSuccess && !redirecting && <FontAwesomeIcon className="ml-2" icon={faCheck} />}
        {redirecting && <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />}
      </Button>
      <p className="text-center text-sm">
        New to kpoppop?{' '}
        <a className="font-semibold text-accent hover:underline" href="/register">
          Register
        </a>
      </p>
    </form>
  );
};

export default LoginForm;
