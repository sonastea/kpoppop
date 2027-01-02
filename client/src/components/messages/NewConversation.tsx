import { Spinner } from 'components/Icon';
import { inputClassName, primaryClassName } from 'components/styles';
import { useEffect, useRef, useState } from 'react';
import { findUserIfExists } from './MessagesAPI';
import { UserCardProps } from './UserCard';

const NewConversation = ({
  isOpen,
  setDrafting,
  setRecipient,
}: {
  /** It's still there for a bit after it closes. */
  isOpen: boolean;
  setDrafting: React.Dispatch<React.SetStateAction<boolean>>;
  setRecipient: (u: UserCardProps) => void;
}) => {
  const [error, setError] = useState<string>();
  const [isSearching, setSearching] = useState(false);
  const [username, setUsername] = useState<string>('');

  /** Only the response to this one counts, the others are about a name that isn't there anymore. */
  const latestSearch = useRef(0);
  const forgetSearch = () => ++latestSearch.current;
  useEffect(
    () => () => {
      forgetSearch();
      // It's the same one when it opens again before it's gone
      setSearching(false);
    },
    [isOpen]
  );

  const findUser = () => {
    const search = forgetSearch();
    const fail = (error: string) => {
      if (search !== latestSearch.current) return;
      setSearching(false);
      setError(error);
    };
    // Phones add a space after a suggestion
    const name = username.trim().replace(/^@/, '');
    if (name === '') {
      setSearching(false);
      setError('Enter a username first.');
    } else {
      setSearching(true);
      findUserIfExists(name).then(
        (user) => {
          if (search !== latestSearch.current) return;
          setSearching(false);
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
    <div className="border-b px-4 py-3">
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
            setSearching(false);
            setUsername(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            // Enter also picks a suggestion while writing Korean or Japanese
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) findUser();
          }}
        />
        <button
          type="button"
          className={primaryClassName}
          aria-busy={isSearching}
          onClick={findUser}
        >
          <span className="grid place-items-center *:col-start-1 *:row-start-1">
            {/* Keeps its width. Most are found before anybody could see the spinner. */}
            <span
              className={`transition-opacity duration-150
                ${isSearching ? 'opacity-0 delay-300' : ''}`}
            >
              Start
            </span>
            {isSearching && (
              <span className="grid animate-fade [animation-delay:300ms]">
                <Spinner />
              </span>
            )}
          </span>
        </button>
      </div>
      <p role="alert" className="text-sm text-error not-empty:mt-1">
        {error}
      </p>
    </div>
  );
};

export default NewConversation;
