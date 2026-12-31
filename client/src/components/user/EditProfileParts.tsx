import { headingClassName, inputClassName, secondaryClassName } from 'components/styles';
import { ComponentProps, ReactNode } from 'react';

export const Card = ({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) => (
  <section className="min-w-0 px-4 py-6 sm:px-6">
    <h2 className={headingClassName}>{title}</h2>
    {description && <p className="mb-5 text-sm text-muted">{description}</p>}
    {children}
  </section>
);

type FieldProps = ComponentProps<'input'> & { label: string; hint: string; error?: string };

export const TextField = ({ id, label, hint, error, ...props }: FieldProps) => (
  <div>
    <label className="font-semibold" htmlFor={id}>
      {label}
    </label>
    <input
      id={id}
      type="text"
      aria-describedby={`${id}-hint ${id}-error`}
      aria-invalid={!!error}
      className={`${inputClassName} mt-1`}
      {...props}
    />
    {!error && (
      <p id={`${id}-hint`} className="mt-1 text-sm wrap-anywhere text-muted">
        {hint}
      </p>
    )}
    <p id={`${id}-error`} role="alert" className="text-sm text-error not-empty:mt-1">
      {error}
    </p>
  </div>
);

type ImageFieldProps = {
  id: string;
  /** What is edited, like "photo". */
  name: string;
  hint: string;
  /** What was picked and isn't saved yet. */
  file?: File;
  /** While it's being saved. */
  isLocked: boolean;
  onPick: (file: File) => void;
};

export const ImageField = ({ id, name, hint, file, isLocked, onPick }: ImageFieldProps) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <p className="font-semibold capitalize">{name}</p>
      <p className={`truncate text-sm ${file ? 'text-accent' : 'text-muted'}`}>
        {file?.name ?? hint}
      </p>
    </div>
    <label
      className={`${secondaryClassName} relative shrink-0 ${
        isLocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      Edit {name}
      <input
        id={id}
        className="sr-only"
        type="file"
        accept="image/*"
        aria-disabled={isLocked}
        onClick={(e) => {
          if (isLocked) e.preventDefault();
          // Picking the same file again wouldn't be a change otherwise
          else e.currentTarget.value = '';
        }}
        onChange={(e) => {
          const picked = e.currentTarget.files?.[0];
          if (picked && !isLocked) onPick(picked);
        }}
      />
    </label>
  </div>
);
