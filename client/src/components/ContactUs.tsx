import { faCopy, faEnvelope } from '@fortawesome/free-regular-svg-icons';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import useCheer from 'hooks/useCheer';
import { ReactNode, useEffect, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import Crowd from './Crowd';
import { overCrowdClassName, secondaryClassName } from './styles';

const ADDRESS = 'help@kpoppop.com';

type Topic = { title: string; text: ReactNode; subject: string; questions: string[] };

/** The email starts with what we would have to ask for otherwise. */
const TOPICS: Topic[] = [
  {
    title: 'I can’t log in',
    text: (
      <>
        Include your username and sign-up email.{' '}
        <span className="inline-block">Never share your password.</span>
      </>
    ),
    subject: 'I can’t log in',
    questions: [
      'Username, if you remember it:',
      'Email you signed up with:',
      'What happens when you log in:',
      '(Please don’t send us your password.)',
    ],
  },
  {
    title: 'Something’s broken',
    text: 'What went wrong? A link or screenshot helps.',
    subject: 'Something’s broken',
    questions: ['What went wrong:', 'Link to the page:', 'Your device and browser:'],
  },
  {
    title: 'I have an idea',
    text: 'What would you like to see on kpoppop?',
    subject: 'An idea for kpoppop',
    questions: ['Your idea:'],
  },
];

const mailto = ({ subject, questions }: Topic) => {
  // Mail apps only see a new line in both of these together
  const body = questions.join('\r\n\r\n');
  return `mailto:${ADDRESS}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

const CopyButton = () => {
  const [copied, setCopied] = useState(false);
  const cheer = useCheer((state) => state.cheer);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ADDRESS);
      setCopied(true);
      cheer();
    } catch {
      toast.error('Unable to copy the address. Please select it and copy it yourself.');
    }
  };

  return (
    <>
      <button
        type="button"
        // As wide in both states, and easier to touch on phones
        className={`${secondaryClassName} min-w-40 max-md:min-h-11`}
        onClick={copy}
      >
        <FontAwesomeIcon
          key={String(copied)}
          className={`mr-2 ${copied ? 'animate-pop' : ''}`}
          icon={copied ? faCheck : faCopy}
        />
        {copied ? 'Copied' : 'Copy address'}
      </button>
      <span role="status" className="sr-only">
        {copied && 'Address copied'}
      </span>
    </>
  );
};

const ContactUs = () => (
  // Phones have less space for the crowd, and only need to scroll past the lights in front
  <div
    className="relative min-h-screen-mobile max-lg:pb-(--crowd-height) max-md:pb-38
      max-md:[--crowd-height:17rem]"
  >
    <Crowd banner={ADDRESS} />
    <div
      className={`${overCrowdClassName} gap-x-12 px-5 pt-8 pb-3 max-md:after:h-8 md:px-10
        md:pt-[clamp(2.5rem,12vh,7rem)] md:pb-6 lg:grid
        lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]`}
    >
      <div>
        <h1
          className="font-display text-4xl leading-none text-balance sm:text-5xl lg:max-w-[10ch]
            lg:text-6xl"
        >
          Talk to the crew
        </h1>
        <p className="mt-3 max-w-md text-lg text-pretty text-muted lg:mt-4">
          Choose a topic to start a draft in your email app, or email us directly.
        </p>
        <p className="mt-4 lg:mt-5">
          <a
            className="text-xl font-bold text-accent hover:underline sm:text-2xl"
            href={`mailto:${ADDRESS}`}
          >
            {ADDRESS}
          </a>
        </p>
        <div className="mt-2.5">
          <CopyButton />
        </div>
      </div>
      <ul className="mt-6 divide-y divide-line border-y border-line lg:mt-0">
        {TOPICS.map((topic) => (
          <li key={topic.title}>
            <a
              href={mailto(topic)}
              className="group flex items-center gap-4 py-4 outline-offset-2 focus-visible:outline-2
                md:py-5"
            >
              <span className="min-w-0 flex-1">
                <span className="sr-only">Start an email: </span>
                <span
                  className="block text-xl font-extrabold tracking-tight transition-colors
                    duration-150 group-hover:text-accent group-focus-visible:text-accent"
                >
                  {topic.title}
                </span>
                <span className="mt-0.5 block text-pretty text-muted">{topic.text}</span>
              </span>
              <FontAwesomeIcon
                icon={faEnvelope}
                className="text-lg text-muted transition-colors duration-150 group-hover:text-accent
                  group-focus-visible:text-accent"
              />
            </a>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

export default ContactUs;
