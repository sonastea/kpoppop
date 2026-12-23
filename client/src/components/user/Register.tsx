import { SITE_KEY } from 'Global.d';
import { useState } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';
import { SubmitHandler, useForm } from 'react-hook-form';
import { anonymous, send } from 'utils/api';
import { Button, Field, Redirecting } from './FormParts';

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
    const body = { username, password, email, recaptcha };
    const response = await send('POST', '/user/register', body, anonymous);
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
    <div className="mt-20 flex justify-center">
      <div
        className="m-1 w-[35rem] max-w-[calc(-1.5em+100vw)] rounded-md border border-gray-300
          bg-slate-100 p-8 shadow-md sm:m-0"
      >
        <form className="space-y-4" id="signupForm" onSubmit={handleSubmit(submitHandler)}>
          <h3 className="py-3 text-center font-semibold">Join kpoppop</h3>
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
            sitekey={SITE_KEY}
            onChange={onVerify}
          />
          {errors.recaptcha?.message && (
            <span className="text-error">{errors.recaptcha.message}</span>
          )}

          <div className="py-3">
            <Button type="submit" disabled={isSubmitting || !recaptcha}>
              Sign Up
            </Button>
          </div>
          {accountCreated && <Redirecting done="Account created successfully." to=" to login" />}
        </form>
      </div>
    </div>
  );
};

export default Register;
