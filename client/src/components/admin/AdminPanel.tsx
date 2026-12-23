import { hideMeme, showMeme } from 'components/meme/MemeAPI';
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
    <div>
      <span>{label}</span>{' '}
      <input
        onChange={(e) => setValue(e.target.value)}
        className="rounded-md border border-black px-1"
      />{' '}
      <button
        className="rounded-md border-2 border-black/50 bg-once-500 px-1"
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
    <div className="flex flex-col space-y-2 p-2">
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
