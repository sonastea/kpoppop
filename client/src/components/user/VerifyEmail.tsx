import { faEnvelope } from '@fortawesome/free-regular-svg-icons';
import { faCheck, faSpinner, faX } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { headingClassName, primaryClassName } from 'components/styles';
import { useEffect, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { anonymous, send } from 'utils/api';
import { Button, Field, FormPage } from './FormParts';

type EmailVerificationData = {
  email: string;
};

const VerifyEmail = () => {
  const [queryParams] = useSearchParams();
  const [loading, setLoading] = useState<boolean>(true);
  const [verified, setVerified] = useState<boolean>();
  const [isResend, setResend] = useState<boolean>();
  const [isFailResend, setIsFail] = useState<boolean>();
  const [verifyError, setVerifyError] = useState<string>(
    'Email verification link expired or invalid'
  );
  const {
    formState: { errors },
    register,
    handleSubmit,
  } = useForm<EmailVerificationData>();

  const resendHandler: SubmitHandler<EmailVerificationData> = async (data) => {
    setResend(true);
    const response = await send('POST', '/email/resend-link', data, anonymous);
    if (response.status === 201) {
      setIsFail(false);
      setVerifyError(`Verification email sent to\n${data.email}`);
    }
    if (response.status === 400) {
      setIsFail(true);
      setTimeout(() => setResend(false), 30000);
      const { message } = await response.json();
      if (message) setVerifyError(message);
    }
  };

  useEffect(() => {
    const token = queryParams.get('token');
    if (!token) window.location.href = '/';
    send('GET', `/email/verify?token=${token}`, undefined, anonymous)
      .then((response) => setVerified(response.status === 200))
      .finally(() => setLoading(false));
  }, [queryParams]);

  if (loading) {
    return (
      <div className="flex h-96 items-end justify-center">
        <FontAwesomeIcon className="text-6xl text-muted" icon={faSpinner} spin />
      </div>
    );
  }

  if (verified) {
    return (
      <FormPage>
        <h1 className={`${headingClassName} text-center`}>Your email is verified</h1>
        <a href="/login" className={`${primaryClassName} mt-6 w-full`}>
          Go to login
        </a>
      </FormPage>
    );
  }

  return (
    <FormPage>
      <form className="space-y-5" id="email-verify-form" onSubmit={handleSubmit(resendHandler)}>
        <div className="text-center text-5xl text-accent">
          <FontAwesomeIcon icon={faEnvelope} />
        </div>
        <h1 className={`${headingClassName} text-center whitespace-pre-line`}>{verifyError}</h1>
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', {
            pattern: {
              value:
                // eslint-disable-next-line no-control-regex, max-len
                /(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?|\[(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?|[a-z0-9-]*[a-z0-9]:(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21-\x5a\x53-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])+)\])/,
              message: 'Please enter a valid email',
            },
          })}
        />
        <Button type="submit" disabled={!!isResend}>
          Resend verification link
          {isFailResend === true && <FontAwesomeIcon className="ml-2 animate-pop" icon={faX} />}
          {isFailResend === false && (
            <FontAwesomeIcon className="ml-2 animate-pop" icon={faCheck} />
          )}
        </Button>
      </form>
    </FormPage>
  );
};

export default VerifyEmail;
