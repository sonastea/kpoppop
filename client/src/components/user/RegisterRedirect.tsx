import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
import Notice from 'components/Notice';
import { primaryClassName } from 'components/styles';
import useDelay from 'hooks/useDelay';
import { useEffect, useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { focusPage, isFocusLost } from 'utils/focus';
import { takeReturnTo } from 'utils/returnTo';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button, Field, FormPage, Redirecting } from './FormParts';

type FormData = {
  username: string;
  password: string;
  email: string;
};

type DiscordUserData = {
  existing?: string;
  hasPassword?: boolean;
  /** By an account of another Discord. */
  isEmailTaken?: boolean;
  email: string;
};

type Step = 'loading' | 'failed' | 'linked' | 'choose' | 'link' | 'reset' | 'create';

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
    clearErrors,
    resetField,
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
        // Discord ended our access, so asking again doesn't help
        navigate(data.message?.includes('Discord') ? '/login?error=discord' : '/');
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

  // Every step takes the place of the one before it, and of the button that had the focus. Not for the
  // first one, which is like any other page that opens.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const hasShownStep = useRef(false);
  useEffect(() => {
    if (step === 'loading') return;
    const wasShown = hasShownStep.current;
    hasShownStep.current = true;
    // It's at the top of the page while trying again, unless they went somewhere else
    const isWaiting = isFocusLost() || document.activeElement?.id === 'main';
    if (!wasShown || !isWaiting) return;
    if (titleRef.current) titleRef.current.focus();
    else focusPage();
  }, [step]);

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

  const goTo = (step: Step) => {
    if (isBusy) return;
    resetField('password');
    setStep(step);
  };

  const linkAccount: SubmitHandler<FormData> = async ({ password }) => {
    if (isBusy) return;
    setBusy(true);
    try {
      const proof = step === 'reset' ? { reset: true } : { password: password || undefined };
      const response = await linkDiscord({ username: data?.existing, ...proof });
      if (response.needsPassword) {
        setBusy(false);
        const message = `That’s not the password of ${data?.existing}.`;
        setError('password', { type: 'manual', message });
        return;
      }
      if (response.statusCode === 429) {
        setBusy(false);
        toast.error('That’s too many tries. Please wait a minute.');
        return;
      }
      if (!response.linked) throw new Error(response.message);
      setFinished(true);
      goHome();
    } catch {
      setBusy(false);
      toast.error('Unable to link your accounts. Please try again.');
      // It could be linked by now, or not be possible anymore
      checkLinked();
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
        <button
          type="button"
          className={primaryClassName}
          onClick={() => {
            focusPage();
            checkLinked();
          }}
        >
          Try again
        </button>
      </Notice>
    );

  if (step === 'linked')
    return (
      <FormPage title="You’re in" titleRef={titleRef}>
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
      text: data?.hasPassword
        ? 'Confirm that it’s yours with its password. You can log in with either from then on.'
        : 'You can log in to it with Discord from then on.',
    },
    reset: {
      title: 'Link it without the password?',
      text: (
        <>
          Whoever uses <b className="text-ink">{data?.existing}</b> now is logged out, and its
          password stops working. Only your Discord account can log in to it then.
        </>
      ),
    },
    create: {
      title: 'Create your account',
      text:
        data?.isEmailTaken || data?.existing
          ? `You’ll log in to it with Discord. Another account uses ${data.email} already, so enter a different email.`
          : 'You’ll log in to it with Discord.',
    },
  }[step];

  return (
    <FormPage title={title} text={text} titleRef={titleRef}>
      <form
        key={step}
        className="animate-appear space-y-4"
        onSubmit={handleSubmit(step === 'create' ? createAccount : linkAccount)}
      >
        {step === 'choose' && (
          <>
            <Button onClick={() => setStep('link')}>Use this account</Button>
            <Button secondary onClick={() => setStep('create')}>
              Create a new account
            </Button>
          </>
        )}

        {(step === 'link' || step === 'reset') && (
          <>
            {step === 'link' && data?.hasPassword && (
              <Field
                label="Password"
                type="password"
                autoComplete="current-password"
                error={errors.password?.message}
                {...register('password')}
              />
            )}
            <Button type="submit" aria-disabled={isBusy}>
              {isBusy ? 'Linking…' : step === 'reset' ? 'Log out others and link' : 'Link account'}
            </Button>
            {step === 'link' && data?.hasPassword && (
              <Button secondary aria-disabled={isBusy} onClick={() => goTo('reset')}>
                I don’t know the password
              </Button>
            )}
            <Button
              secondary
              aria-disabled={isBusy}
              onClick={() => goTo(step === 'reset' ? 'link' : 'choose')}
            >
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
              autoCapitalize="none"
              autoComplete="username"
              aria-invalid={!!errors.username}
              aria-describedby="taken"
              {...register('username', { required: true })}
            />
            <Field
              label="Email"
              type="email"
              autoComplete="email"
              // The API reports both a taken username and a taken email this way
              error={errors.username?.message}
              errorId="taken"
              {...register('email', { required: true, onChange: () => clearErrors('username') })}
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
