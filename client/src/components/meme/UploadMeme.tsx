import { faImage } from '@fortawesome/free-regular-svg-icons';
import { faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  cardClassName,
  headingClassName,
  inputClassName,
  primaryClassName,
} from 'components/styles';
import { DragEvent, useEffect, useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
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
  const [status, setStatus] = useState<'editing' | 'uploading' | 'uploaded'>('editing');
  const [file, setFile] = useState<File>();
  const [verdict, setVerdict] = useState({ postable: false, flagged: false });
  const [detecting, setDetecting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const latestChange = useRef(0);
  const panelRef = useRef(null);
  const { showUploadMeme, setShowUploadMeme } = useUploadMemeStore();
  const {
    formState: { errors },
    register,
    handleSubmit,
  } = useForm<MemeFormData>();
  const preview = useObjectUrl(file);

  /** Forgets whatever was picked before, and the verdict on it that may still be on its way. */
  const change = (file?: File) => {
    setFile(file);
    setVerdict({ postable: false, flagged: false });
    setDetecting(false);
    return ++latestChange.current;
  };

  const pick = async (files: File[]) => {
    if (files.length === 0) return;
    if (files.length > 1) {
      toast.error('Cannot post more than 1 photo.');
      return;
    }
    const [picked] = files;
    if (!SUPPORTED.includes(picked.type)) {
      toast.error(`We do not support ${picked.type || 'these'} files`);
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
      change();
      toast.error('Unable to check this image. Please try again.');
    } finally {
      if (current === latestChange.current) setDetecting(false);
    }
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
    if (status !== 'editing') return;
    if (!file) {
      toast.error('Choose a photo first.');
      return;
    }
    if (detecting) {
      toast.info('Still checking your photo.');
      return;
    }
    if (!verdict.postable) {
      toast.error('This content has been flagged as potentially explicit.');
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
        setStatus('uploaded');
        toast.success('Successfully uploaded meme.');
        setTimeout(() => window.location.reload(), 1500);
        return;
      }

      if (response.status === 401 || response.status === 403) {
        toast.error('You must be logged in to submit a meme.');
      } else {
        toast.error(response.status === 422 ? (await response.json()).message : 'Upload failed.');
      }
    } catch (err) {
      console.log(err);
      toast.error('Failed to upload meme.');
    }
    setStatus('editing');
  };

  if (!showUploadMeme) return null;

  return (
    <Dialog
      open
      onClose={() => setShowUploadMeme(false)}
      initialFocus={panelRef}
      className="fixed inset-0 z-100 overflow-y-auto"
    >
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden />
      <div className="relative grid min-h-full items-end sm:place-items-center sm:p-4">
        <DialogPanel
          ref={panelRef}
          className={`${cardClassName} relative w-full max-w-xl outline-hidden
            max-sm:rounded-b-none`}
          onPaste={(e) => pick([...e.clipboardData.files])}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <form onSubmit={handleSubmit(memeHandler)} className="space-y-5 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <DialogTitle className={headingClassName}>Upload a meme</DialogTitle>
              <button
                onClick={() => setShowUploadMeme(false)}
                type="button"
                aria-label="Close"
                className="-mr-2 grid size-10 place-items-center rounded-full hover:bg-raised"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* Always here, so that it can be used by keyboards and screen readers */}
            <input
              id="file-input"
              type="file"
              accept={SUPPORTED.join()}
              aria-label="Photo"
              className="peer sr-only"
              tabIndex={preview ? -1 : 0}
              onClick={preloadModel}
              onInput={(e) => {
                const files = [...(e.currentTarget.files ?? [])];
                // Allows picking the same one again after removing it
                e.currentTarget.value = '';
                pick(files);
              }}
            />

            {preview && (
              <div className="relative overflow-hidden rounded-xl bg-raised">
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
                  className="absolute top-3 right-3 grid size-10 place-items-center rounded-full
                    bg-black/75 text-white hover:bg-black"
                  onClick={() => change()}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>
            )}

            {!preview && (
              <label
                htmlFor="file-input"
                className={`grid min-h-56 cursor-pointer place-content-center justify-items-center
                gap-1 rounded-xl border-2 border-dashed p-6 text-center transition-colors
                duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2
                peer-focus-visible:outline-accent hover:border-primary hover:bg-tint
                ${dragging ? 'border-primary bg-tint' : 'border-edge'}`}
              >
                <FontAwesomeIcon className="mb-2 text-4xl text-accent" icon={faImage} />
                <span className="font-semibold">
                  <span className="pointer-coarse:hidden">
                    Drop a photo here, or click to choose
                  </span>
                  <span className="pointer-fine:hidden">Choose a photo</span>
                </span>
                <span className="text-sm text-muted">PNG, JPG or GIF</span>
              </label>
            )}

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
                {...register('title', {
                  required: true,
                  minLength: 3,
                  maxLength: MAX_TITLE_CHAR_LENGTH,
                  validate: profanityFilter,
                })}
              />
              <p id="title-error" className="mt-1 text-sm text-error empty:hidden">
                {errors.title?.type === 'minLength' && 'Title must be a minimum 3 characters.'}
                {errors.title?.type === 'maxLength' &&
                  `Title must be a maximum of ${MAX_TITLE_CHAR_LENGTH} characters.`}
                {errors.title?.type === 'validate' && 'Title contains a swear word.'}
              </p>
            </div>

            <button
              type="submit"
              className={`${primaryClassName} w-full`}
              disabled={status !== 'editing'}
            >
              {{ editing: 'Post', uploading: 'Posting…', uploaded: 'Posted!' }[status]}
            </button>
          </form>
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default UploadMeme;
