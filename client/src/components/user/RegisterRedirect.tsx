import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
import Notice from 'components/Notice';
import { primaryClassName } from 'components/styles';
import useDelay from 'hooks/useDelay';
import { useEffect, useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { takeReturnTo } from 'utils/returnTo';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button, Field, FormPage, Redirecting } from './FormParts';

type FormData = {
  username: string;
  email: string;
};

type DiscordUserData = {
  existing?: string;
  email: string;
};

type Step = 'loading' | 'failed' | 'linked' | 'choose' | 'link' | 'create';

const RegisterRedirect = () => {
  const [data, setData] = useState<DiscordUserData>();
  const [step, setStep] = useState<Step>('loading');
  const [finished, setFinished] = useState(false);
  /** Until it fails, or the next page opens. */
  const [isBusy, setBusy] = useState(false);
  const navigate = useNavigate();
  const delay = useDelay();
  const {
    formState: { errors },
    register,
    handleSubmit,
    setError,
  } = useForm<FormData>();

  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // Loads the page, because the session has a username now
  const goHome = () =>
    setTimeout(() => {
      const returnTo = takeReturnTo();
      if (isMounted.current) window.location.assign(returnTo);
      // They went to another page meanwhile, so that is where they want to be
      else window.location.reload();
    }, 2000);

  const checkLinked = async () => {
    setStep('loading');
    try {
      const data = await linkedDiscord();
      if (!isMounted.current) return;
      if (data.statusCode === 403) {
        if (data.message?.includes('banned')) toast.error(data.message);
        navigate('/');
        return;
      }
      if (data.statusCode) throw new Error(data.message);
      setData(data);
      // This page already knows their username
      if (data.linked) delay(() => window.location.assign(takeReturnTo()), 1000);
      setStep(data.linked ? 'linked' : data.existing ? 'choose' : 'create');
    } catch {
      setStep('failed');
    }
  };

  useEffect(() => {
    checkLinked();
  }, []);

  const createAccount: SubmitHandler<FormData> = async (values) => {
    if (isBusy) return;
    setBusy(true);
    const response = await createLocalLinkedUser(values).catch(() => undefined);
    if (response?.userId) {
      setFinished(true);
      goHome();
      return;
    }
    setBusy(false);
    if (response?.errors) setError('username', { type: 'manual', message: response.errors.User });
    else toast.error('Unable to create your account. Please try again later.');
  };

  const linkAccount = async () => {
    if (isBusy) return;
    setBusy(true);
    try {
      const response = await linkDiscord({ username: data?.existing, email: data?.email });
      if (!response.linked) throw new Error(response.message);
      setFinished(true);
      goHome();
    } catch {
      setBusy(false);
      toast.error('Unable to link your accounts. Please try again later.');
    }
  };

  if (step === 'loading')
    return (
      <p role="status" className="px-5 py-8 text-muted md:px-10">
        <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />
        Checking your Discord account…
      </p>
    );

  if (step === 'failed')
    return (
      <Notice
        title="Unable to check your Discord account"
        text="Check your connection, or try again in a moment."
      >
        <button type="button" className={primaryClassName} onClick={checkLinked}>
          Try again
        </button>
      </Notice>
    );

  if (step === 'linked')
    return (
      <FormPage title="You’re in">
        <Redirecting done="You’re logged in." />
      </FormPage>
    );

  const { title, text } = {
    choose: {
      title: 'Is this your account?',
      text: (
        <>
          <b className="text-ink">{data?.existing}</b> uses the same email as your Discord account,{' '}
          {data?.email}.
        </>
      ),
    },
    link: {
      title: `Link ${data?.existing} to Discord?`,
      text: 'You can log in to it with Discord from then on.',
    },
    create: {
      title: 'Create your account',
      text: 'You’ll log in to it with Discord.',
    },
  }[step];

  return (
    <FormPage title={title} text={text}>
      <form key={step} className="animate-appear space-y-4" onSubmit={handleSubmit(createAccount)}>
        {step === 'choose' && (
          <>
            <Button onClick={() => setStep('link')}>Use this account</Button>
            <Button secondary onClick={() => setStep('create')}>
              Create a new account
            </Button>
          </>
        )}

        {step === 'link' && (
          <>
            <Button aria-disabled={isBusy} onClick={linkAccount}>
              {isBusy ? 'Linking…' : 'Link account'}
            </Button>
            <Button secondary aria-disabled={isBusy} onClick={() => !isBusy && setStep('choose')}>
              Back
            </Button>
            {finished && <Redirecting done="Accounts linked." />}
          </>
        )}

        {step === 'create' && (
          <>
            <Field
              label="Username"
              type="text"
              autoComplete="username"
              aria-invalid={!!errors.username}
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
            <Button type="submit" aria-disabled={isBusy}>
              {isBusy ? 'Creating…' : 'Create account'}
            </Button>
            {data?.existing && (
              <Button secondary aria-disabled={isBusy} onClick={() => !isBusy && setStep('choose')}>
                Back
              </Button>
            )}
            {finished && <Redirecting done="Account created." />}
          </>
        )}
      </form>
    </FormPage>
  );
};

export default RegisterRedirect;
