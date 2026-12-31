import { faCheck, faEye, faEyeSlash, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import DiscordLoginButton from 'components/button/DiscordLoginButton';
import { LoginFormData, useAuth } from 'contexts/AuthContext';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type ReCAPTCHA from 'react-google-recaptcha';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toastOnNextPage } from 'utils/nextPageToast';
import { Button, CAPTCHA_FAILED, Field, Or } from './FormParts';

const Captcha = lazy(() => import('./Captcha'));

const FAILED = 'Unable to log in. Please try again in a moment.';

/** `returnTo` is the page that opens after logging in. */
const LoginForm = ({ returnTo = '/' }: { returnTo?: string }) => {
  const {
    formState: { errors, isSubmitting },
    register,
    handleSubmit,
    setError,
    clearErrors,
  } = useForm<LoginFormData>();
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  // Once the API asks for it, after too many wrong passwords
  const [needsCaptcha, setNeedsCaptcha] = useState(false);
  const [recaptcha, setRecaptcha] = useState<string | null>(null);
  const captcha = useRef<ReCAPTCHA>(null);
  const { login, updateUser } = useAuth();
  const isLoggingIn = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Its window can be closed before the API responds, and before the page opens
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const loginHandler: SubmitHandler<LoginFormData> = async (data) => {
    if (!data.password || !data.username || isLoggingIn.current) return;
    if (loginSuccess) return;
    if (needsCaptcha && !recaptcha) {
      setError('recaptcha', { type: 'manual', message: 'Confirm that you’re not a robot first.' });
      return;
    }
    isLoggingIn.current = true;
    try {
      const response = await login(recaptcha ? { ...data, recaptcha } : data);
      if (!response.ok) {
        // Each verification only works once
        setRecaptcha(null);
        captcha.current?.reset();

        const { status } = response;
        const body = [401, 403, 422].includes(status)
          ? await response.json().catch(() => undefined)
          : undefined;
        if (body?.captcha) setNeedsCaptcha(true);

        if (status === 422) {
          const message = 'Confirm that you’re not a robot to log in.';
          setError('recaptcha', { type: 'manual', message });
        } else {
          // 403 when the password is right, but the account is banned
          const messages: Record<number, string | undefined> = {
            401: 'Incorrect username or password.',
            403: body?.message,
            429: 'That’s too many tries. Please wait a minute.',
          };
          setError('password', { type: 'manual', message: messages[status] || FAILED });
        }
      }
      if (response.status === 201 && isMounted.current) {
        setLoginSuccess(true);
        timers.current = [
          setTimeout(() => setRedirecting(true), 500),
          setTimeout(() => {
            toastOnNextPage(`You’re logged in as ${data.username}.`);
            window.location.href = returnTo;
          }, 1000),
        ];
      }
      // Error responses have a body too, but it isn't a user
      if (response.ok) updateUser(await response.json());
    } catch (error) {
      console.error(error);
      setError('password', { type: 'manual', message: FAILED });
    } finally {
      isLoggingIn.current = false;
    }
  };

  return (
    <form className="space-y-5" id="loginForm" onSubmit={handleSubmit(loginHandler)}>
      <DiscordLoginButton returnTo={returnTo} />
      <Or />

      {/* Capitals matter in both, and phones start with one in anything that isn't hidden */}
      <Field
        label="Username"
        type="text"
        autoCapitalize="none"
        autoComplete="username"
        {...register('username')}
      />
      <Field
        label="Password"
        type={showPassword ? 'text' : 'password'}
        autoCapitalize="none"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      >
        <button
          type="button"
          className="grid h-10 w-10 place-items-center text-muted transition-colors duration-150
            hover:text-ink"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          onClick={() => setShowPassword((toggle) => !toggle)}
        >
          <FontAwesomeIcon icon={showPassword ? faEye : faEyeSlash} />
        </button>
      </Field>

      {needsCaptcha && (
        <Suspense>
          <Captcha
            ref={captcha}
            onChange={(token) => {
              if (token) clearErrors('recaptcha');
              setRecaptcha(token);
            }}
            onError={() => setError('recaptcha', { type: 'manual', message: CAPTCHA_FAILED })}
            error={errors.recaptcha?.message}
          />
        </Suspense>
      )}

      {/* Always here, because screen readers only read what changes in it */}
      <p role="status" className="sr-only">
        {loginSuccess && 'You’re logged in. Redirecting…'}
      </p>
      <Button type="submit" aria-disabled={isSubmitting}>
        {loginSuccess ? 'You’re logged in' : 'Log in'}
        {loginSuccess && !redirecting && (
          <FontAwesomeIcon className="ml-2 animate-pop" icon={faCheck} />
        )}
        {redirecting && <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />}
      </Button>
      <p className="text-center text-sm">
        New to kpoppop?{' '}
        <a className="font-semibold text-accent hover:underline" href="/register">
          Register
        </a>
      </p>
      <p className="text-center text-sm">
        Forgot your password?{' '}
        <a className="font-semibold text-accent hover:underline" href="/contact">
          Contact us
        </a>
      </p>
    </form>
  );
};

export default LoginForm;
