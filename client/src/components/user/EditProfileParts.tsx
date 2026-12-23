import { ComponentProps, ReactNode } from 'react';

const buttonClassName =
  'rounded-md px-4 py-2 text-sm font-semibold transition-[background-color,scale] duration-150 ' +
  'ease-out outline-offset-2 outline-once-600 focus-visible:outline-2 ' +
  'has-focus-visible:outline-2 motion-safe:active:scale-[0.97] disabled:cursor-not-allowed ' +
  'disabled:opacity-50 disabled:active:scale-100';
export const primaryClassName = `${buttonClassName} bg-once-200 text-once-800 hover:bg-once-300`;
export const secondaryClassName = `${buttonClassName} bg-slate-100 text-slate-700
  hover:bg-slate-200`;

export const Card = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-xs sm:p-6">
    <h2 className="text-xl font-bold">{title}</h2>
    <p className="mb-5 text-sm text-slate-500">{description}</p>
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
      className="mt-1 block w-full rounded-md border border-slate-400 px-3 py-2 outline-hidden
        focus:border-once focus:ring-2 focus:ring-once-200 aria-invalid:border-error"
      {...props}
    />
    <p
      id={`${id}-hint`}
      className={`mt-1 text-sm wrap-anywhere ${error ? 'text-error' : 'text-slate-500'}`}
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
      <p className={`truncate text-sm ${file ? 'text-once-700' : 'text-slate-500'}`}>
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
