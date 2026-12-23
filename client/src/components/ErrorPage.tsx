import { Link } from 'react-router';

const ErrorPage: React.FC = () => {
  return (
    <div
      className="flex h-screen-mobile w-full items-center justify-center bg-gray-200/60
        sm:h-screen-larger"
    >
      <span
        className="absolute mx-auto box-content flex w-fit border bg-linear-to-r from-once-600
          to-ponce-600 bg-clip-text py-2 text-center text-6xl font-extrabold text-transparent
          blur-xl select-none"
      >
        Back to kpoppop
      </span>
      <Link
        to="/"
        className="relative top-0 flex h-auto w-fit items-center justify-center bg-linear-to-r
          from-once-600 to-ponce-600 bg-clip-text py-2 text-center text-6xl font-extrabold
          text-transparent select-auto hover:text-thrice"
      >
        Back to kpoppop
      </Link>
    </div>
  );
};

export default ErrorPage;
