import { faGear } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Avatar from 'components/Avatar';
import Lightstick from 'components/Lightstick';
import { cardClassName, primaryClassName, secondaryClassName } from 'components/styles';
import { useAuth, User } from 'contexts/AuthContext';
import { toggleTheme, useIsDark } from 'hooks/useTheme';
import { Link } from 'react-router';
import { gradientFor } from 'utils/gradient';
import { resized } from 'utils/meme';
import useUploadMemeStore from './hooks/useUploadMeme';

const You = ({ user }: { user: User & { username: string } }) => {
  const setShowUploadMeme = useUploadMemeStore((state) => state.setShowUploadMeme);
  const { username, displayname, photo, banner } = user;

  return (
    <section className={`${cardClassName} overflow-hidden`} aria-label="You">
      <div
        className="h-20 bg-cover bg-center"
        style={{
          // The gradient stays visible when the banner fails to load
          backgroundImage: [
            ...(banner ? [`url("${encodeURI(resized(banner, 480))}")`] : []),
            gradientFor(username),
          ].join(', '),
        }}
      />
      <div className="relative flow-root px-4 pb-4">
        <Link
          to="/profile/settings"
          aria-label="Profile settings"
          title="Profile settings"
          className="absolute top-0 right-3 grid size-10 place-items-center rounded-full text-muted
            transition-colors duration-150 hover:bg-raised hover:text-ink"
        >
          <FontAwesomeIcon icon={faGear} />
        </Link>
        <Link className="group block w-fit max-w-full" to={`/user/${username}`}>
          <Avatar
            photo={photo}
            username={username}
            alt=""
            className="relative -mt-8 h-16 w-16 rounded-full border-4 border-card bg-tint
              object-cover"
          />
          <span className="mt-1 block truncate text-lg font-bold group-hover:underline">
            {displayname || username}
          </span>
          {displayname && <span className="block truncate text-sm text-muted">{username}</span>}
        </Link>
        <button
          type="button"
          className={`${primaryClassName} mt-4 w-full`}
          onClick={() => setShowUploadMeme(true)}
        >
          Upload a meme
        </button>
      </div>
    </section>
  );
};

const Join = () => (
  <section className={`${cardClassName} p-5`}>
    <h2 className="font-display text-2xl leading-tight text-balance">Got a meme to share?</h2>
    <p className="mt-2 text-sm text-muted">
      Join kpoppop to post your own, like the good ones and message other fans.
    </p>
    <div className="mt-4 grid gap-2">
      <Link className={primaryClassName} to="/register">
        Register
      </Link>
      <Link className={secondaryClassName} to="/login">
        Log in
      </Link>
    </div>
  </section>
);

const LightsSwitch = () => {
  const isDark = useIsDark();

  return (
    <button
      type="button"
      className="group flex w-full items-center gap-3 rounded-2xl p-2 text-left font-display text-xl
        leading-tight"
      onClick={toggleTheme}
    >
      <Lightstick
        className="h-40 shrink-0 origin-bottom rotate-6 transition-[rotate] duration-200 ease-out
          motion-safe:group-hover:-rotate-6"
      />
      <span className="text-balance transition-colors duration-150 group-hover:text-accent">
        Turn the lights {isDark ? 'back on' : 'off'}
      </span>
    </button>
  );
};

/** On the left of the posts, when there is space for it. */
const HomeSidebar = () => {
  const { user } = useAuth();
  const username = user?.username;

  return (
    <aside className="sticky top-20 grid gap-6 self-start" aria-label="Your account">
      {username ? <You user={{ ...user, username }} /> : <Join />}
      <LightsSwitch />
    </aside>
  );
};

export default HomeSidebar;
