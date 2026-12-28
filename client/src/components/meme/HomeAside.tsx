import { headingClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import { Link } from 'react-router';
import PopularMemes from './PopularMemes';

const Join = () => (
  <section className="border-b pb-6">
    <h2 className={headingClassName}>You’re on next</h2>
    <p className="mt-1 text-muted">
      <Link className="font-semibold text-accent hover:underline" to="/register">
        Register
      </Link>{' '}
      to post memes, comment and message other fans.
    </p>
  </section>
);

/** On the right of the posts, when there is space for it. */
const HomeAside = ({ removed }: { removed?: number[] }) => {
  const { user, session } = useAuth();

  return (
    <div className="sticky top-0 grid gap-6 self-start py-6">
      {!user?.username && session !== 'checking' && <Join />}
      <PopularMemes removed={removed} />
    </div>
  );
};

export default HomeAside;
