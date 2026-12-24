import Crowd from './Crowd';
import { primaryClassName } from './styles';

const ErrorPage = () => (
  <>
    <Crowd />
    <main className="relative mx-auto max-w-2xl px-4 pt-[20vh] text-center">
      <h1 className="font-display text-4xl text-balance md:text-6xl">This page won’t open</h1>
      <p className="mt-4 mb-8 text-lg text-muted">
        The link may be wrong, or something broke on our side.
      </p>
      {/* Loads everything again, in case that is what broke */}
      <a href="/" className={`${primaryClassName} text-lg`}>
        Back to kpoppop
      </a>
    </main>
  </>
);

export default ErrorPage;
