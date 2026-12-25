import ConfirmDialog from 'components/ConfirmDialog';
import { hideMeme, showMeme } from 'components/meme/MemeAPI';
import { NotFound } from 'components/Notice';
import {
  cardClassName,
  headingClassName,
  inputClassName,
  secondaryClassName,
} from 'components/styles';
import { banUser, modUser, unbanUser, unmodUser } from 'components/user/UserAPI';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { useId, useState } from 'react';

type Action = {
  label: string;
  /** Resolves to what changed, which has an `id` when it worked. */
  send: (target: string) => Promise<{ id?: number; message?: string; error?: string }>;
  /** Says what happened to the target. */
  done: string;
  /** What to know before doing it. Doesn't ask when left out. */
  warning?: string;
  isHarmless?: boolean;
};

type ActionsProps = {
  title: string;
  label: string;
  placeholder: string;
  /** Finds the target in what was typed, or undefined when it isn't one. */
  parse: (text: string) => string | undefined;
  /** How the target is shown. */
  name: (target: string) => string;
  invalid: string;
  actions: Action[];
};

const Actions = ({ title, label, placeholder, parse, name, invalid, actions }: ActionsProps) => {
  const id = useId();
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState<{ action: Action; target: string }>();
  const [result, setResult] = useState<{ text: string; isError?: boolean }>();

  const run = async ({ label, send, done }: Action, target: string) => {
    setPending(true);
    setResult(undefined);
    const failed = `Couldn’t ${label.toLowerCase()} ${name(target)}.`;
    try {
      const { id, error, message } = await send(target);
      // `error` is only the name of the status when there is a `message` too
      const reason = message ?? error;
      setResult(
        id
          ? { text: `Done, ${name(target)} ${done}.` }
          : {
              // The API doesn't explain failures like a post that isn't there
              text: `${failed} ${reason === 'Internal server error' ? 'Does it exist?' : reason}`,
              isError: true,
            }
      );
    } catch {
      setResult({ text: `${failed} Please try again later.`, isError: true });
    }
    setPending(false);
  };

  const start = (action: Action) => {
    const target = parse(text.trim());
    if (!target) setResult({ text: invalid, isError: true });
    else if (action.warning) setAsking({ action, target });
    else run(action, target);
  };

  return (
    <section className={`${cardClassName} p-5 sm:p-6`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="mb-4 text-lg font-bold">
        {title}
      </h2>
      <label className="mb-1 block font-semibold" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={inputClassName}
        placeholder={placeholder}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setResult(undefined);
        }}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            className={secondaryClassName}
            disabled={pending}
            onClick={() => start(action)}
          >
            {action.label}
          </button>
        ))}
      </div>
      <p
        role="status"
        // Not hidden while it's empty, because screen readers would miss what appears in it
        className={`font-semibold wrap-anywhere not-empty:mt-4 not-empty:animate-appear
          ${result?.isError ? 'text-error' : ''}`}
      >
        {result?.text}
      </p>

      {asking && (
        <ConfirmDialog
          title={`${asking.action.label} ${name(asking.target)}?`}
          label={asking.action.label}
          pendingLabel="Saving…"
          isDanger={!asking.action.isHarmless}
          // What came of it is shown in the panel, whether it worked or not
          confirm={() => run(asking.action, asking.target)}
          failed=""
          onClose={() => setAsking(undefined)}
        >
          <p className="text-muted">{asking.action.warning}</p>
        </ConfirmDialog>
      )}
    </section>
  );
};

const BANNING: Action[] = [
  {
    label: 'Ban',
    send: (username) => banUser({ username }),
    done: 'is banned',
    warning: 'They won’t be able to use their account until somebody unbans them.',
  },
  { label: 'Unban', send: (username) => unbanUser({ username }), done: 'is no longer banned' },
];

const ROLES: Action[] = [
  {
    label: 'Make moderator',
    send: (username) => modUser({ username }),
    done: 'is a moderator',
    warning: 'They’ll be able to hide posts and to ban people.',
    isHarmless: true,
  },
  {
    label: 'Remove as moderator',
    send: (username) => unmodUser({ username }),
    done: 'is a regular user',
    warning: 'They’ll no longer be able to moderate.',
  },
];

const POSTS: Action[] = [
  { label: 'Hide', send: hideMeme, done: 'is hidden' },
  { label: 'Show', send: showMeme, done: 'is visible to everyone' },
];

const username = {
  label: 'Username',
  placeholder: 'username',
  parse: (text: string) => text.replace(/^@/, '') || undefined,
  name: (target: string) => `@${target}`,
  invalid: 'Enter a username first.',
};

const AdminPanel = () => {
  const { user, session } = useAuth();
  if (!isModerator(user)) return session === 'checking' ? null : <NotFound />;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6">
      <h1 className={headingClassName}>Moderation</h1>
      <Actions
        title="Posts"
        label="Link or number of the post"
        placeholder="https://kpoppop.com/meme/123"
        parse={(text) => /(?:^#?|\/meme\/)(\d+)(?:$|[/?#])/.exec(text)?.[1]}
        name={(target) => `post #${target}`}
        invalid="Enter the link or the number of a post first."
        actions={POSTS}
      />
      <Actions title="Bans" {...username} actions={BANNING} />
      {/* The API only lets admins do this */}
      {user?.role === 'ADMIN' && <Actions title="Moderators" {...username} actions={ROLES} />}
    </div>
  );
};

export default AdminPanel;
