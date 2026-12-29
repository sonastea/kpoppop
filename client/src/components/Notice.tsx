import { ReactNode } from 'react';
import { Link } from 'react-router';
import Crowd from './Crowd';
import { overCrowdClassName, primaryClassName } from './styles';

type NoticeProps = {
  title: string;
  text?: ReactNode;
  /** For a page that is part of the site, instead of one that went wrong. */
  quiet?: boolean;
  /** What to do instead. A link to the home page when left out. */
  children?: ReactNode;
};

/** Takes the place of a page that has nothing to show, except for the crowd that waits for it. */
const Notice = ({ title, text, quiet, children }: NoticeProps) => (
  <>
    <Crowd />
    <div
      className={`${overCrowdClassName} px-5 pb-8 md:px-10
        ${quiet ? 'pt-10' : 'pt-[clamp(2.5rem,12vh,7rem)]'}`}
    >
      <h1
        className={`font-display text-balance wrap-anywhere ${
          quiet
            ? 'text-4xl leading-none sm:text-5xl'
            : 'max-w-[16ch] text-4xl leading-none sm:text-5xl lg:text-6xl'
          }`}
      >
        {title}
      </h1>
      {text && <p className="mt-5 max-w-md text-lg text-pretty text-muted">{text}</p>}
      <div className="mt-7 flex flex-wrap gap-2">
        {children ?? (
          <Link className={primaryClassName} to="/">
            Back to feed
          </Link>
        )}
      </div>
    </div>
  </>
);

export const NotFound = () => (
  <Notice
    title="Wrong stage door"
    text="This page doesn’t exist. The link may be wrong or out of date."
  />
);

export default Notice;
