import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from 'components/Crowd';
import {
  inputClassName,
  overCrowdClassName,
  widePrimaryClassName,
  wideSecondaryClassName,
} from 'components/styles';
import { ComponentProps, ReactNode, Ref, useId } from 'react';

export const CAPTCHA_FAILED = 'Unable to check that you’re not a robot. Please reload the page.';

type FormPageProps = {
  title: string;
  /** What it's for, below the title. */
  text?: ReactNode;
  /** To focus the title when it changes without opening another page. */
  titleRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
};

/** A page that is only a form. The crowd is waiting next to it. */
export const FormPage = ({ title, text, titleRef, children }: FormPageProps) => (
  <>
    <div
      className="relative min-h-screen-mobile max-lg:pb-(--crowd-height) lg:grid
        lg:grid-cols-[minmax(0,1fr)_26rem] xl:grid-cols-[minmax(0,1fr)_30rem]"
    >
      {/* Below the form when there is no space next to it */}
      <Crowd className="max-lg:absolute max-lg:bottom-0 max-lg:left-0" />
      {/* As high as the form next to it, but only the text is in front of the crowd */}
      <div>
        <div
          className={`${overCrowdClassName} px-5 pt-8 pb-6 md:px-10 md:pt-[clamp(2.5rem,12vh,7rem)]`}
        >
          <h1
            ref={titleRef}
            tabIndex={-1}
            aria-describedby={text ? 'form-text' : undefined}
            className="max-w-[14ch] font-display text-4xl leading-none text-balance wrap-anywhere
              outline-none sm:text-5xl lg:text-6xl"
          >
            {title}
          </h1>
          {text && (
            <p
              id="form-text"
              className="mt-3 max-w-md text-lg text-balance wrap-anywhere text-muted"
            >
              {text}
            </p>
          )}
        </div>
      </div>
      <div
        // The crowd ends here, also when there is more space on the right of it
        className="relative border-line bg-page px-5 pt-2 pb-10 md:px-10 lg:border-l
          lg:pt-[clamp(2.5rem,12vh,7rem)] lg:after:pointer-events-none lg:after:fixed
          lg:after:inset-y-0 lg:after:right-0 lg:after:w-[calc((100%-var(--shell))/2)]
          lg:after:bg-page"
      >
        {children}
      </div>
    </div>
  </>
);

type FieldProps = ComponentProps<'input'> & {
  label: string;
  /** What to know before filling it in. */
  hint?: string;
  error?: string;
  /** For an error that is about another field too, which can be described by it then. */
  errorId?: string;
};

export const Field = ({ label, hint, error, errorId, children, ...props }: FieldProps) => {
  const id = useId();
  const describedBy = errorId ?? `${id}-error`;

  return (
    <div className="relative">
      <label>
        <span className="mb-1 block font-semibold">{label}</span>
        <input
          required
          className={`${inputClassName} ${children ? 'pr-12' : ''}`}
          aria-invalid={!!error}
          aria-describedby={`${id}-hint ${describedBy}`}
          {...props}
        />
      </label>
      {/* On top of the end of the input */}
      {children && <div className="absolute top-7 right-1">{children}</div>}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      <p id={describedBy} role="alert" className="text-sm text-error not-empty:mt-1">
        {error}
      </p>
    </div>
  );
};

/** Between two ways of doing the same. */
export const Or = () => (
  <p
    className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line
      after:h-px after:flex-1 after:bg-line"
  >
    or
  </p>
);

type ButtonProps = ComponentProps<'button'> & { secondary?: boolean };

export const Button = ({ secondary, ...props }: ButtonProps) => (
  <button
    type="button"
    className={secondary ? wideSecondaryClassName : widePrimaryClassName}
    {...props}
  />
);

export const Redirecting = ({ done, to = '' }: { done: string; to?: string }) => (
  <div role="status" className="animate-appear text-center">
    {done}
    <br />
    <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />
    Redirecting{to}…
  </div>
);
