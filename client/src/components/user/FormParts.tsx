import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from 'components/Crowd';
import {
  cardClassName,
  inputClassName,
  widePrimaryClassName,
  wideSecondaryClassName,
} from 'components/styles';
import { ComponentProps, ReactNode, useId } from 'react';

export const CAPTCHA_FAILED = 'Unable to check that you’re not a robot. Please reload the page.';

/** A page that is only a form. */
export const FormPage = ({ children }: { children: ReactNode }) => (
  <>
    <Crowd />
    <div className="relative mx-auto w-full max-w-md px-3 py-8 sm:py-14">
      <div className={`${cardClassName} p-6 sm:p-8`}>{children}</div>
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
