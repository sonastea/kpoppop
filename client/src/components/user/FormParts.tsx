import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ComponentProps } from 'react';

type FieldProps = ComponentProps<'input'> & { label: string; error?: string };

export const Field = ({ label, error, className, ...props }: FieldProps) => (
  <div>
    <label>
      <span className="mb-2 block font-bold">{label}</span>
      <input
        required
        className={`w-full rounded border border-gray-300 p-1 focus:border-once focus:outline-hidden
          disabled:cursor-not-allowed ${className ?? ''}`}
        {...props}
      />
    </label>
    {error && <div className="mt-1 text-center text-error">{error}</div>}
  </div>
);

export const Button = ({ className, ...props }: ComponentProps<'button'>) => (
  <button
    type="button"
    className={`w-full overflow-hidden rounded-md bg-once-400 px-2 py-2 font-semibold transition
      duration-400 hover:bg-once ${className ?? ''}`}
    {...props}
  />
);

export const Redirecting = ({ done, to = '' }: { done: string; to?: string }) => (
  <div className="text-center">
    {done}
    <br />
    <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />
    Redirecting{to}...
  </div>
);
