import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
import { headingClassName } from 'components/styles';
import { useEffect, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { takeReturnTo } from 'utils/returnTo';
import { Button, Field, FormPage, Redirecting } from './FormParts';

type FormData = {
  username: string;
  email: string;
};

type DiscordUserData = {
  existing?: string;
  email: string;
};

const RegisterRedirect = () => {
  const [data, setData] = useState<DiscordUserData>();
  const [step, setStep] = useState<'loading' | 'linked' | 'choose' | 'link' | 'create'>('loading');
  const [finished, setFinished] = useState(false);
  /** Until it fails, or the next page opens. */
  const [isBusy, setBusy] = useState(false);
  const navigate = useNavigate();
  const {
    formState: { errors },
    register,
    handleSubmit,
    setError,
  } = useForm<FormData>();

  // Loads the page, because the session has a username now
  const goHome = (delay: number) => setTimeout(() => window.location.assign(takeReturnTo()), delay);

  useEffect(() => {
    const checkLinked = async () => {
      let next: typeof step = 'create';
      try {
        const data = await linkedDiscord();
        if (data.statusCode === 403) {
          if (data.message?.includes('banned')) toast.error(data.message);
          navigate('/');
        }
        if (data.linked) {
          next = 'linked';
          goHome(1000);
        } else if (data.existing) next = 'choose';
        setData(data);
      } finally {
        setStep(next);
      }
    };
    checkLinked();
  }, []);

  const createAccount: SubmitHandler<FormData> = async (values) => {
    if (isBusy) return;
    setBusy(true);
    const response = await createLocalLinkedUser(values).catch(() => undefined);
    if (response?.userId) {
      setFinished(true);
      goHome(2000);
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
      goHome(2000);
    } catch {
      setBusy(false);
      toast.error('Failed to link accounts. Please try again later.');
    }
  };

  if (step === 'loading') return null;

  if (step === 'linked')
    return (
      <FormPage>
        <Redirecting done="You’re logged in." />
      </FormPage>
    );

  const title = `${headingClassName} text-center wrap-anywhere`;

  return (
    <FormPage>
      <form key={step} className="animate-appear space-y-4" onSubmit={handleSubmit(createAccount)}>
        {step === 'choose' && (
          <>
            <h1 className={title}>You already have an account</h1>
            <p className="pb-2 text-center wrap-anywhere text-muted">
              <b className="text-ink">{data?.existing}</b> uses the same email as your Discord
              account, {data?.email}.
            </p>
            <Button onClick={() => setStep('link')}>Use this account</Button>
            <Button secondary onClick={() => setStep('create')}>
              Create a new account
            </Button>
          </>
        )}

        {step === 'link' && (
          <>
            <h1 className={title}>Link {data?.existing} to Discord?</h1>
            <p className="pb-2 text-center text-muted">
              You can log in to it with Discord from then on.
            </p>
            <Button aria-disabled={isBusy} onClick={linkAccount}>
              {isBusy ? 'Linking…' : 'Link account'}
            </Button>
            <Button secondary aria-disabled={isBusy} onClick={() => !isBusy && setStep('choose')}>
              Back
            </Button>
            {finished && <Redirecting done="Account linked successfully." />}
          </>
        )}

        {step === 'create' && (
          <>
            <h1 className={title}>Create your account</h1>
            <p className="pb-2 text-center text-muted">You’ll log in to it with Discord.</p>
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
            <Button type="submit" aria-disabled={isBusy}>
              {isBusy ? 'Creating…' : 'Create account'}
            </Button>
            {finished && <Redirecting done="Account created successfully." />}
          </>
        )}
      </form>
    </FormPage>
  );
};

export default RegisterRedirect;
