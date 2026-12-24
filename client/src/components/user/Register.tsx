import { SITE_KEY } from 'Global.d';
import DiscordLoginButton from 'components/button/DiscordLoginButton';
import { headingClassName } from 'components/styles';
import { useIsDark } from 'hooks/useTheme';
import { useState } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import { anonymous, send } from 'utils/api';
import { Button, Field, FormPage, Or, Redirecting } from './FormParts';

type FormData = {
  username: string;
  email: string;
  password: string;
  password2: string;
  recaptcha: string | null;
};

declare const grecaptcha: ReCAPTCHA;

const Register = () => {
  const [accountCreated, setAccountCreated] = useState(false);
  const [recaptcha, setRecaptcha] = useState<string | null>(null);
  const isDark = useIsDark();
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
    if (response.status === 422) {
      setError('recaptcha', { type: 'manual', message: 'Verify the recaptcha again.' });
    }

    const data = await response.json();
    if (data.id) {
      setAccountCreated(true);
      setTimeout(() => (window.location.href = '/login'), 2000);
    }
    if (data.errors) setError('username', { type: 'manual', message: data.errors.User });

    // Each verification only works once
    setRecaptcha(null);
    grecaptcha.reset();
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

        <ReCAPTCHA
          className="overflow-auto pt-3"
          id="recaptcha"
          theme={isDark ? 'dark' : 'light'}
          // It only reads the theme once
          key={`${isDark}`}
          sitekey={SITE_KEY}
          onChange={onVerify}
        />
        <p role="alert" className="text-center text-sm text-error">
          {errors.recaptcha?.message}
        </p>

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
