import { faImage } from '@fortawesome/free-regular-svg-icons';
import { faCheck, faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Modal from 'components/Modal';
import { inputClassName, primaryClassName, widePrimaryClassName } from 'components/styles';
import useDelay from 'hooks/useDelay';
import { DragEvent, useEffect, useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { MAX_UPLOAD_SIZE, tooBigGif } from 'utils/meme';
import { profanityFilter } from 'utils/profanity-filter';
import { compressImage } from './CompressImage';
import { submitMeme } from './MemeAPI';
import useUploadMemeStore from './hooks/useUploadMeme.tsx';

export type PredictionType = {
  className: string;
  probability: number;
};

type MemeFormData = { title: string };

const MAX_TITLE_CHAR_LENGTH = 320;
const COMPRESSIBLE = ['image/png', 'image/jpg', 'image/jpeg'];
const SUPPORTED = ['image/gif', ...COMPRESSIBLE];

const moderate = ({ className, probability }: PredictionType) => ({
  postable: className !== 'Porn' || probability <= 0.5,
  flagged: ['Porn', 'Hentai', 'Sexy'].includes(className) && probability > 0.25,
});

/** Url to show a file with, until another one is picked. */
const useObjectUrl = (file?: File) => {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setUrl(url);
    return () => {
      setUrl(undefined);
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return url;
};

const UploadMeme = () => {
  const [status, setStatus] = useState<'editing' | 'uploading' | 'uploaded' | 'held'>('editing');
  const [file, setFile] = useState<File>();
  const [verdict, setVerdict] = useState({ postable: false, flagged: false });
  const [detecting, setDetecting] = useState(false);
  /** Toasts can't be reached while a dialog is open, so this shows what went wrong in it. */
  const [problem, setProblem] = useState('');
  /** The same for the photo, which shows below that. */
  const [photoProblem, setPhotoProblem] = useState('');
  const [dragging, setDragging] = useState(false);
  const latestChange = useRef(0);
  const delay = useDelay();
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showUploadMeme, setShowUploadMeme } = useUploadMemeStore();
  const {
    formState: { errors },
    register,
    handleSubmit,
    reset,
  } = useForm<MemeFormData>();
  const preview = useObjectUrl(file);
  /** What changes after it was sent would be lost. */
  const isLocked = status !== 'editing';

  /** Forgets whatever was picked before, and the verdict on it that may still be on its way. */
  const change = (file?: File) => {
    setFile(file);
    setVerdict({ postable: false, flagged: false });
    setDetecting(false);
    return ++latestChange.current;
  };

  const pick = async (files: File[]) => {
    if (files.length === 0 || isLocked) return;
    setPhotoProblem('');
    if (files.length > 1) {
      setPhotoProblem('Choose one photo at a time.');
      return;
    }
    const [picked] = files;
    if (!SUPPORTED.includes(picked.type)) {
      setPhotoProblem('Choose a PNG, JPG or GIF.');
      return;
    }

    // Only the others get compressed
    if (picked.type === 'image/gif' && picked.size > MAX_UPLOAD_SIZE) {
      setPhotoProblem(tooBigGif(picked));
      return;
    }

    const current = change(picked);
    setDetecting(true);
    try {
      const { identifyImage } = await import('./IdentifyImage.tsx');
      const prediction = await identifyImage(picked);
      if (current === latestChange.current) setVerdict(moderate(prediction));
    } catch {
      if (current !== latestChange.current) return;
      // The button to remove it goes away
      if (previewRef.current?.contains(document.activeElement)) fileInputRef.current?.focus();
      change();
      setPhotoProblem('Unable to check this photo. Please try again.');
    } finally {
      if (current === latestChange.current) setDetecting(false);
    }
  };

  const close = () => setShowUploadMeme(false);

  /** It stays mounted, so the next post would start with this one. */
  const startOver = () => {
    if (status !== 'held') return;
    change();
    reset();
    setStatus('editing');
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick([...e.dataTransfer.files]);
  };

  // Picking a file takes a while, and so does downloading what checks it
  const preloadModel = () => {
    import('./IdentifyImage.tsx').then(({ loadModel }) => loadModel()).catch(() => {});
  };

  const memeHandler: SubmitHandler<MemeFormData> = async ({ title }) => {
    if (isLocked) return;
    setProblem('');
    if (!file) {
      setPhotoProblem('Choose a photo first.');
      return;
    }
    if (detecting) {
      setPhotoProblem('Still checking your photo. Try again in a moment.');
      return;
    }
    if (!verdict.postable) {
      setPhotoProblem('This content has been flagged as potentially explicit.');
      return;
    }

    setStatus('uploading');
    try {
      const formData = new FormData();
      formData.append('file', COMPRESSIBLE.includes(file.type) ? await compressImage(file) : file);
      formData.append('title', title);
      formData.append('url', '');
      formData.append('flagged', JSON.stringify(verdict.flagged));

      const response = await submitMeme(formData);
      if (response.status === 201) {
        const meme = await response.json().catch(() => undefined);
        if (meme?.flagged) {
          setStatus('held');
          return;
        }
        setStatus('uploaded');
        // Not when they're on another page by now, which would lose what they do there
        delay(() => window.location.reload(), 1500);
        return;
      }

      if (response.status === 401 || response.status === 403) {
        setProblem('You must be logged in to submit a meme.');
      } else {
        const { message = 'Upload failed.' } = response.status === 422 ? await response.json() : {};
        setProblem(response.status === 413 ? 'That photo can be at most 2 MB.' : message);
      }
    } catch (err) {
      console.log(err);
      setProblem('Upload failed. Check your connection and try again.');
    }
    setStatus('editing');
  };

  return (
    <Modal
      sheet
      open={showUploadMeme}
      onClose={close}
      afterClose={startOver}
      title="Upload a meme"
      className="max-w-xl"
      onPaste={(e) => pick([...e.clipboardData.files])}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      {/* Always here, because screen readers only read what changes in it */}
      <div role="status">
        {status === 'held' && (
          <div className="animate-appear">
            <p className="font-bold">Your meme is waiting for approval.</p>
            <p className="mt-1 text-muted">
              A moderator looks at every GIF and some photos before they show up.
            </p>
          </div>
        )}
      </div>

      {status === 'held' ? (
        <div className="mt-5 flex justify-end">
          <button autoFocus className={primaryClassName} type="button" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(memeHandler)} className="space-y-5">
          {/* Always here, so that it can be used by keyboards and screen readers */}
          <input
            ref={fileInputRef}
            id="file-input"
            type="file"
            accept={SUPPORTED.join()}
            // The label is only there without a photo
            aria-label={preview && 'Choose a photo'}
            aria-describedby="photo-error"
            className="peer sr-only"
            tabIndex={preview ? -1 : 0}
            onClick={(e) => (isLocked ? e.preventDefault() : preloadModel())}
            onInput={(e) => {
              const files = [...(e.currentTarget.files ?? [])];
              // Allows picking the same one again after removing it
              e.currentTarget.value = '';
              pick(files);
            }}
          />

          {preview && (
            <div
              ref={previewRef}
              // The input still has the focus after picking it with a keyboard
              className="relative animate-appear overflow-hidden rounded-photocard bg-raised
                outline-offset-2 outline-accent peer-focus-visible:outline-2"
            >
              <img className="mx-auto max-h-[45vh]" src={preview} alt="Preview" />
              {detecting && (
                <p
                  role="status"
                  className="absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1 text-sm
                    font-semibold text-white"
                >
                  <FontAwesomeIcon className="mr-2" icon={faSpinner} spin />
                  Checking your photo…
                </p>
              )}
              <button
                type="button"
                aria-label="Remove photo"
                aria-disabled={isLocked}
                className="absolute top-3 right-3 grid size-10 place-items-center rounded-full
                  bg-black/75 text-white transition-colors duration-150 hover:bg-black
                  aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                onClick={() => {
                  if (isLocked) return;
                  change();
                  // Instead of this button, which goes away
                  fileInputRef.current?.focus();
                }}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
          )}

          {!preview && (
            <label
              htmlFor="file-input"
              className={`grid min-h-56 cursor-pointer place-content-center justify-items-center
                gap-1 rounded-photocard border-2 border-dashed p-6 text-center transition-colors
                duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2
                peer-focus-visible:outline-accent hover:border-primary hover:bg-tint
                ${dragging ? 'border-primary bg-tint' : 'border-edge'}`}
            >
              <FontAwesomeIcon
                className={`mb-2 text-4xl text-accent transition-[translate] duration-200 ease-out
                  ${dragging ? 'motion-safe:-translate-y-2' : ''}`}
                icon={faImage}
              />
              <span className="font-semibold">
                <span className="pointer-coarse:hidden">Drop a photo here, or click to choose</span>
                <span className="pointer-fine:hidden">Choose a photo</span>
              </span>
              <span className="text-sm text-muted">PNG, JPG, or a GIF up to 2 MB</span>
            </label>
          )}
          {/* Not hidden while it's empty, because screen readers would miss what appears in it */}
          <p
            id="photo-error"
            role="alert"
            className="text-sm text-error not-empty:-mt-4 empty:sr-only"
          >
            {photoProblem}
          </p>

          <div>
            <label className="mb-1 block font-semibold" htmlFor="title-input">
              Title
            </label>
            <input
              id="title-input"
              required
              className={inputClassName}
              type="text"
              aria-invalid={!!errors.title}
              aria-describedby="title-error"
              readOnly={isLocked}
              {...register('title', {
                required: true,
                minLength: 3,
                maxLength: MAX_TITLE_CHAR_LENGTH,
                validate: profanityFilter,
              })}
            />
            <p id="title-error" role="alert" className="text-sm text-error not-empty:mt-1">
              {errors.title?.type === 'minLength' && 'Use at least 3 characters.'}
              {errors.title?.type === 'maxLength' &&
                `Use at most ${MAX_TITLE_CHAR_LENGTH} characters.`}
              {errors.title?.type === 'validate' && 'Leave out the swear word.'}
            </p>
          </div>

          <div className="not-has-[[role=alert]:not(:empty)]:sr-only">
            <p role="alert" className="text-sm text-error">
              {problem}
            </p>
            <p role="status" className="sr-only">
              {status === 'uploaded' && 'Your meme is posted.'}
            </p>
          </div>
          <button
            type="submit"
            className={widePrimaryClassName}
            // Not `disabled`, which would drop the focus out of the dialog
            aria-disabled={isLocked}
          >
            {{ editing: 'Post', uploading: 'Posting…', uploaded: 'Posted' }[status]}
            {status === 'uploaded' && (
              <FontAwesomeIcon className="ml-2 animate-pop" icon={faCheck} />
            )}
          </button>
        </form>
      )}
    </Modal>
  );
};

export default UploadMeme;
