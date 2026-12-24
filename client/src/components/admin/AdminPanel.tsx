import { hideMeme, showMeme } from 'components/meme/MemeAPI';
import { inputClassName, primaryClassName } from 'components/styles';
import { banUser, modUser, unmodUser } from 'components/user/UserAPI';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { toast } from 'react-toastify/unstyled';

type ActionProps = {
  label: string;
  button: string;
  send: (value?: string) => Promise<unknown>;
  /** Which fields of the response to show. Shows all of them when left out. */
  fields?: string[];
};

const Action = ({ label, button, send, fields }: ActionProps) => {
  const [value, setValue] = useState<string>();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-48 font-semibold">{label}</span>
      <input
        onChange={(e) => setValue(e.target.value)}
        aria-label={label}
        className={`${inputClassName} max-w-xs`}
      />
      <button
        className={primaryClassName}
        onClick={async () => toast.info(JSON.stringify(await send(value), fields, 2))}
      >
        {button}
      </button>
    </div>
  );
};

const MEME_FIELDS = ['id', 'title', 'authorId', 'active', 'flagged'];

const AdminPanel = () => {
  const { user } = useAuth();
  if (!isModerator(user)) return null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      {/* The API only lets admins do this */}
      {user?.role === 'ADMIN' && (
        <>
          <Action
            label="Moderator username"
            button="Mod user"
            send={(username) => modUser({ username })}
          />
          <Action
            label="Unmod username"
            button="Unmod user"
            send={(username) => unmodUser({ username })}
          />
        </>
      )}
      <Action label="Ban username" button="Ban user" send={(username) => banUser({ username })} />
      <Action label="Hide meme:" button="Hide Meme id" send={hideMeme} fields={MEME_FIELDS} />
      <Action label="Show meme:" button="Show Meme id" send={showMeme} fields={MEME_FIELDS} />
    </div>
  );
};

export default AdminPanel;
