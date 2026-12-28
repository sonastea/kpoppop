import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from 'components/Crowd';
import { inputClassName, widePrimaryClassName, wideSecondaryClassName } from 'components/styles';
import { ComponentProps, ReactNode, useId } from 'react';

export const CAPTCHA_FAILED = 'Unable to check that you’re not a robot. Please reload the page.';

type FormPageProps = {
  title: string;
  /** What it's for, below the title. */
  text?: ReactNode;
  children?: ReactNode;
};

/** A page that is only a form. The crowd is waiting next to it. */
export const FormPage = ({ title, text, children }: FormPageProps) => (
  <>
    <div
      className="relative min-h-screen-mobile max-lg:pb-[19rem] lg:grid
        lg:grid-cols-[minmax(0,1fr)_26rem] xl:grid-cols-[minmax(0,1fr)_30rem]"
    >
      {/* Below the form when there is no space next to it */}
      <Crowd className="max-lg:absolute max-lg:bottom-0" />
      <div className="relative px-5 pt-8 pb-6 md:px-10 md:pt-[clamp(2.5rem,12vh,7rem)]">
        <h1
          className="max-w-[12ch] font-display text-5xl leading-[0.95] text-balance wrap-anywhere
            lg:text-6xl xl:text-7xl"
        >
          {title}
        </h1>
        {text && <p className="mt-4 max-w-md text-lg wrap-anywhere text-muted">{text}</p>}
      </div>
      <div
        className="relative border-line bg-page px-5 pt-2 pb-10 md:px-10 lg:border-x
          lg:pt-[clamp(2.5rem,12vh,7rem)]"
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
};

export const Field = ({ label, hint, error, children, ...props }: FieldProps) => {
  const id = useId();

  return (
    <div className="relative">
      <label>
        <span className="mb-1 block font-semibold">{label}</span>
        <input
          required
          className={inputClassName}
          aria-invalid={!!error}
          aria-describedby={`${id}-hint ${id}-error`}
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
      <p id={`${id}-error`} role="alert" className="text-sm text-error not-empty:mt-1">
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
    Redirecting{to}...
  </div>
);
