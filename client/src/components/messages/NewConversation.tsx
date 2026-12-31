import { inputClassName, primaryClassName } from 'components/styles';
import { useEffect, useRef, useState } from 'react';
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

  /** Only the response to this one counts, the others are about a name that isn't there anymore. */
  const latestSearch = useRef(0);
  const forgetSearch = () => ++latestSearch.current;
  useEffect(() => () => void forgetSearch(), []);

  const findUser = () => {
    const search = forgetSearch();
    const fail = (error: string) => {
      if (search === latestSearch.current) setError(error);
    };
    // Phones add a space after a suggestion
    const name = username.trim().replace(/^@/, '');
    if (name === '') {
      setError('Enter a username first.');
    } else {
      findUserIfExists(name).then(
        (user) => {
          if (search !== latestSearch.current) return;
          if (user.id) {
            setDrafting(false);
            setRecipient(user);
          } else if (user.errors?.User) fail('Nobody has that username.');
          else fail('Unable to look for them. Please try again.');
        },
        () => fail('Unable to look for them. Please try again.')
      );
    }
  };

  return (
    <div className="w-full shrink-0 animate-appear border-b px-4 py-3 [--from:-0.375rem]">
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
            forgetSearch();
            setUsername(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            // Enter also picks a suggestion while writing Korean or Japanese
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) findUser();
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
