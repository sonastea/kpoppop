import { faDiscord } from '@fortawesome/free-brands-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { API_URL } from 'Global.d';
import { Link } from 'react-router';

const DiscordLoginButton = () => {
  return (
    <Link to={`${API_URL}/auth/discord/redirect`}>
      <button
        type="button"
        className="w-full rounded-full bg-[#5865f2] px-5 py-2 font-semibold whitespace-nowrap
          text-white transition-colors duration-150 hover:bg-[#4752c4]"
      >
        <FontAwesomeIcon className="mr-2" icon={faDiscord} />
        Login with Discord
      </button>
    </Link>
  );
};
export default DiscordLoginButton;
