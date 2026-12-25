import DiscordLoginButton from 'components/button/DiscordLoginButton';
import { headingClassName } from 'components/styles';
import { useRef, useState } from 'react';
import type ReCAPTCHA from 'react-google-recaptcha';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import { anonymous, send } from 'utils/api';
import Captcha from './Captcha';
import { Button, CAPTCHA_FAILED, Field, FormPage, Or, Redirecting } from './FormParts';

type FormData = {
  username: string;
  email: string;
  password: string;
  password2: string;
  recaptcha: string | null;
};

const Register = () => {
  const [accountCreated, setAccountCreated] = useState(false);
  const [recaptcha, setRecaptcha] = useState<string | null>(null);
  const captcha = useRef<ReCAPTCHA>(null);
  const {
    formState: { errors, isSubmitting },
    register,
    handleSubmit,
    setError,
    getValues,
    clearErrors,
  } = useForm<FormData>();

  const onVerify = (token: string | null) => {
    if (token) clearErrors('recaptcha');
    setRecaptcha(token);
  };

  const submitHandler: SubmitHandler<FormData> = async ({ username, password, email }) => {
    if (!recaptcha) {
      setError('recaptcha', { type: 'manual', message: 'Confirm that you’re not a robot first.' });
      return;
    }
    const body = { username, password, email, recaptcha };
    const response = await send('POST', '/user/register', body, anonymous).catch(() => undefined);
    if (!response) {
      toast.error('Unable to create your account. Please try again later.');
      return;
    }
    // Each verification only works once
    setRecaptcha(null);
    captcha.current?.reset();

    if (response.status === 422) {
      setError('recaptcha', { type: 'manual', message: 'Confirm that you’re not a robot again.' });
      return;
    }
    if (response.status === 429) {
      toast.error('That’s too many tries. Please wait a minute.');
      return;
    }

    const data = await response.json().catch(() => undefined);
    if (data?.id) {
      setAccountCreated(true);
      setTimeout(() => (window.location.href = '/login'), 2000);
    } else if (data?.errors) {
      setError('username', { type: 'manual', message: data.errors.User });
    } else {
      toast.error('Unable to create your account. Please try again later.');
    }
  };

  return (
    <FormPage>
      <form className="space-y-4" id="signupForm" onSubmit={handleSubmit(submitHandler)}>
        <h1 className={`${headingClassName} text-center`}>Join kpoppop</h1>
        <DiscordLoginButton />
        <Or />
        <Field
          label="Username"
          type="text"
          autoComplete="username"
          {...register('username', { required: true })}
        />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          // The API reports both a taken username and a taken email this way
          error={errors.username?.message}
          {...register('email', { required: true })}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password', {
            required: true,
            minLength: { value: 8, message: 'Password must have at least 8 characters.' },
          })}
        />
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.password2?.message}
          {...register('password2', {
            required: true,
            validate: (value) => value === getValues('password') || 'Passwords do not match',
          })}
        />

        <div className="pt-3">
          <Captcha
            ref={captcha}
            onChange={onVerify}
            onError={() => setError('recaptcha', { type: 'manual', message: CAPTCHA_FAILED })}
            error={errors.recaptcha?.message}
          />
        </div>

        <div className="pt-2">
          <Button type="submit" disabled={isSubmitting}>
            Register
          </Button>
        </div>
        <p className="text-center text-sm">
          Already have an account?{' '}
          <a className="font-semibold text-accent hover:underline" href="/login">
            Log in
          </a>
        </p>
        {accountCreated && <Redirecting done="Account created successfully." to=" to login" />}
      </form>
    </FormPage>
  );
};

export default Register;
