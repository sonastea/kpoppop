import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { createLocalLinkedUser, linkDiscord, linkedDiscord } from 'components/auth/DiscordAPI';
import { useEffect, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import { Button, Field, Redirecting } from './FormParts';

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

  const goHome = (delay: number) => setTimeout(() => navigate('/'), delay);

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
    const response = await linkDiscord({ username: data?.existing, email: data?.email });
    if (response.linked) setFinished(true);
    else toast.error('Failed to link accounts. Please try again later.');
    goHome(2000);
  };

  if (step === 'loading') return null;

  if (step === 'linked') {
    return (
      <div className="mt-20 text-center text-xl font-bold text-once">
        Found linked account, redirecting...
        <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />
      </div>
    );
  }

  return (
    <div className="mt-20 flex items-center justify-center">
      <form
        className="space-y-4 rounded-sm border border-once-200 p-8 shadow-md md:max-w-lg"
        onSubmit={handleSubmit(createAccount)}
      >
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
            <h3 className="py-3 text-center font-bold whitespace-nowrap">
              Link account to {data?.SocialType}?
            </h3>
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
    </div>
  );
};

export default RegisterRedirect;
