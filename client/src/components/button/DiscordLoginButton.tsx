import { faDiscord } from '@fortawesome/free-brands-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { API_URL } from 'Global.d';
import { rememberReturnTo } from 'utils/returnTo';

/** Registers too, when there is no account for it yet. */
const DiscordLoginButton = ({ returnTo = '/' }: { returnTo?: string }) => (
  <a
    href={`${API_URL}/auth/discord/redirect`}
    onClick={() => rememberReturnTo(returnTo)}
    className="block w-full rounded-full border border-transparent bg-[#5865f2] px-5 py-2
      text-center font-semibold whitespace-nowrap text-white outline-offset-2
      transition-[background-color,scale] duration-150 ease-out hover:bg-[#4752c4]
      focus-visible:outline-2 motion-safe:active:scale-[0.97]"
  >
    <FontAwesomeIcon className="mr-2" icon={faDiscord} />
    Continue with Discord
  </a>
);

export default DiscordLoginButton;
