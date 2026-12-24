import { inputClassName, primaryClassName } from 'components/styles';
import { useState } from 'react';
import { findUserIfExists } from './MessagesAPI';
import { UserCardProps } from './UserCard';

const NewConversation = ({
  setDrafting,
  setRecipient,
}: {
  setDrafting: React.Dispatch<React.SetStateAction<boolean>>;
  setRecipient: (u: UserCardProps | null) => void;
}) => {
  const [error, setError] = useState<string>();
  const [username, setUsername] = useState<string>('');

  const findUser = () => {
    if (username.length < 1) {
      setError('Please enter a valid username.');
    } else {
      findUserIfExists(username).then((user) => {
        if (user.errors?.User) setError('Username does not exist.');

        if (user.id) {
          setDrafting(false);
          setRecipient(user);
        }
      });
    }
  };

  return (
    <div className="mb-4 w-full shrink-0 md:w-1/3">
      <div className="flex gap-2">
        <input
          className={inputClassName}
          aria-label="Send to username"
          placeholder="Send to username"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') findUser();
          }}
        />
        <button type="button" className={primaryClassName} onClick={findUser}>
          Start
        </button>
      </div>
      {error && <p className="mt-1 text-sm text-error">{error}</p>}
    </div>
  );
};

export default NewConversation;
