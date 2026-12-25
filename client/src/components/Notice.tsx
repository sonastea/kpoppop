import { ReactNode } from 'react';
import { Link } from 'react-router';
import Lightstick from './Lightstick';
import { headingClassName, primaryClassName } from './styles';

type NoticeProps = {
  title: string;
  text?: string;
  /** What to do instead. A link to the home page when left out. */
  children?: ReactNode;
};

/** Takes the place of a page that has nothing to show. */
const Notice = ({ title, text, children }: NoticeProps) => (
  <div
    className="flex min-h-[calc(100dvh-10rem)] flex-col items-center justify-center px-4 py-8
      text-center"
  >
    <Lightstick className="mb-6 h-48 origin-bottom rotate-6 animate-wave" />
    <h1 className={headingClassName}>{title}</h1>
    {text && <p className="mt-2 max-w-sm text-muted">{text}</p>}
    <div className="mt-5 flex gap-2">
      {children ?? (
        <Link className={primaryClassName} to="/">
          Back to the memes
        </Link>
      )}
    </div>
  </div>
);

export const NotFound = () => (
  <Notice title="This page doesn’t exist" text="The link may be wrong or out of date." />
);

export default Notice;
