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
      findUserIfExists(username).then(
        (user) => {
          if (user.errors?.User) setError('Username does not exist.');

          if (user.id) {
            setDrafting(false);
            setRecipient(user);
          }
        },
        () => setError('Unable to look for them. Please try again.')
      );
    }
  };

  return (
    <div className="mb-3 w-full shrink-0 animate-appear p-px [--from:-0.375rem]">
      <div className="flex gap-2">
        <input
          className={inputClassName}
          autoFocus
          autoCapitalize="none"
          autoComplete="off"
          aria-label="Username"
          aria-invalid={!!error}
          placeholder="Their username"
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
      <p role="alert" className="text-sm text-error not-empty:mt-1">
        {error}
      </p>
    </div>
  );
};

export default NewConversation;
