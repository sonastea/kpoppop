import {
  cardClassName,
  headingClassName,
  inputClassName,
  secondaryClassName,
} from 'components/styles';
import { ComponentProps, ReactNode } from 'react';

export const Card = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section className={`${cardClassName} min-w-0 p-4 sm:p-6`}>
    <h2 className={headingClassName}>{title}</h2>
    <p className="mb-5 text-sm text-muted">{description}</p>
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
      aria-describedby={`${id}-hint`}
      aria-invalid={!!error}
      className={`${inputClassName} mt-1`}
      {...props}
    />
    <p
      id={`${id}-hint`}
      className={`mt-1 text-sm wrap-anywhere ${error ? 'text-error' : 'text-muted'}`}
    >
      {error ?? hint}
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
  onPick: (file: File) => void;
};

export const ImageField = ({ id, name, hint, file, onPick }: ImageFieldProps) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <p className="font-semibold capitalize">{name}</p>
      <p className={`truncate text-sm ${file ? 'text-accent' : 'text-muted'}`}>
        {file?.name ?? hint}
      </p>
    </div>
    <label className={`${secondaryClassName} relative shrink-0 cursor-pointer`}>
      Edit {name}
      <input
        id={id}
        className="sr-only"
        type="file"
        accept="image/*"
        // Picking the same file again wouldn't be a change otherwise
        onClick={(e) => (e.currentTarget.value = '')}
        onChange={(e) => {
          const picked = e.currentTarget.files?.[0];
          if (picked) onPick(picked);
        }}
      />
    </label>
  </div>
);
