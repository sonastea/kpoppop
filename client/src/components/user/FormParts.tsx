import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from 'components/Crowd';
import { cardClassName, inputClassName, primaryClassName } from 'components/styles';
import { ComponentProps, ReactNode } from 'react';

/** A page that is only a form. */
export const FormPage = ({ children }: { children: ReactNode }) => (
  <>
    <Crowd />
    <div className="relative mx-auto w-full max-w-md px-3 py-8 sm:py-14">
      <div className={`${cardClassName} p-6 sm:p-8`}>{children}</div>
    </div>
  </>
);

type FieldProps = ComponentProps<'input'> & { label: string; error?: string };

export const Field = ({ label, error, children, ...props }: FieldProps) => (
  <div className="relative">
    <label>
      <span className="mb-1 block font-semibold">{label}</span>
      <input required className={inputClassName} {...props} />
    </label>
    {/* On top of the end of the input */}
    {children && <div className="absolute top-7 right-1">{children}</div>}
    {error && <div className="mt-1 text-sm text-error">{error}</div>}
  </div>
);

export const Button = ({ className, ...props }: ComponentProps<'button'>) => (
  <button type="button" className={`${primaryClassName} w-full ${className ?? ''}`} {...props} />
);

export const Redirecting = ({ done, to = '' }: { done: string; to?: string }) => (
  <div className="text-center">
    {done}
    <br />
    <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />
    Redirecting{to}...
  </div>
);
