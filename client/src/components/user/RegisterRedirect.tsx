import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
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
  SocialType: string;
  existing?: string;
  email: string;
};

const RegisterRedirect = () => {
  const [data, setData] = useState<DiscordUserData>();
  const [step, setStep] = useState<'loading' | 'linked' | 'choose' | 'link' | 'create'>('loading');
  const [finished, setFinished] = useState(false);
  const [isLinking, setLinking] = useState(false);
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
      let isLinked = false;
      try {
        const data = await linkedDiscord();
        if (data.statusCode === 403) {
          if (data.message?.includes('banned')) toast.error(data.message);
          navigate('/');
        }
        isLinked = data.linked;
        if (isLinked) goHome(1000);
        setData(data);
      } finally {
        setStep(isLinked ? 'linked' : 'choose');
      }
    };
    checkLinked();
  }, []);

  const createAccount: SubmitHandler<FormData> = async (values) => {
    const response = await createLocalLinkedUser(values);
    if (response.userId) {
      setFinished(true);
      goHome(2000);
    }
    if (response.errors) setError('username', { type: 'manual', message: response.errors.User });
  };

  const linkAccount = async () => {
    setLinking(true);
    try {
      const response = await linkDiscord({ username: data?.existing, email: data?.email });
      if (!response.linked) throw new Error(response.message);
      setFinished(true);
      goHome(2000);
    } catch {
      setLinking(false);
      toast.error('Failed to link accounts. Please try again later.');
    }
  };

  if (step === 'loading') return null;

  if (step === 'linked') {
    return (
      <div className="mt-20 text-center text-xl font-bold text-accent">
        Found linked account, redirecting...
        <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />
      </div>
    );
  }

  return (
    <FormPage>
      <form key={step} className="animate-appear space-y-4" onSubmit={handleSubmit(createAccount)}>
        {step === 'choose' && (
          <>
            {data?.existing && (
              <>
                <h3 className="py-3 text-center font-bold">
                  Found existing account with email {data.email}
                </h3>
                <Button onClick={() => setStep('link')}>
                  Link account <span className="underline">{data.existing}</span> to{' '}
                  {data.SocialType}
                </Button>
                <h3 className="text-center font-bold">or</h3>
              </>
            )}
            <Button onClick={() => setStep('create')}>Link and create a new account.</Button>
          </>
        )}

        {step === 'link' && (
          <>
            <h3 className="py-3 text-center font-bold">Link account to {data?.SocialType}?</h3>
            <Field label="Username" type="text" disabled placeholder={data?.existing} />
            <Field label="Email" type="email" disabled placeholder={data?.email} />
            <div className="flex space-x-3 py-3">
              <Button disabled={isLinking} onClick={linkAccount}>
                Yes
              </Button>
              <Button disabled={isLinking} onClick={() => window.location.reload()}>
                No
              </Button>
            </div>
            {finished && <Redirecting done="Account linked successfully." />}
          </>
        )}

        {step === 'create' && (
          <>
            <h3 className="py-3 text-center font-semibold">Create new kpoppop account</h3>
            <Field label="Username" type="text" {...register('username', { required: true })} />
            <Field
              label="Email"
              type="email"
              error={errors.username?.message}
              {...register('email', { required: true })}
            />
            <Button type="submit">Link to discord</Button>
            {finished && <Redirecting done="Account created successfully." />}
          </>
        )}
      </form>
    </FormPage>
  );
};

export default RegisterRedirect;
