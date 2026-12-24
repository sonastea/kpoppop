import { faCheck, faHourglass, faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  cardClassName,
  headingClassName,
  inputClassName,
  primaryClassName,
} from 'components/styles';
import { useRef, useState } from 'react';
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

export type MemeFormData = {
  title: string;
  url?: string | undefined;
  file?: FileList | undefined;
};

const MAX_TITLE_CHAR_LENGTH = 320;
const COMPRESSIBLE = ['image/png', 'image/jpg', 'image/jpeg'];
const VIDEOS = ['video/quicktime', 'video/mp4'];
const SUPPORTED = ['image/gif', ...COMPRESSIBLE, ...VIDEOS];

const moderate = ({ className, probability }: PredictionType) => ({
  postable: className !== 'Porn' || probability <= 0.5,
  flagged: ['Porn', 'Hentai', 'Sexy'].includes(className) && probability > 0.25,
});

const UploadMeme = () => {
  const [isUploading, setUploading] = useState<boolean>(false);
  const [uploadFinished, setUploadFinished] = useState<boolean>(false);
  const [files, setFiles] = useState<FileList | null>();
  const [previewURL, setPreviewURL] = useState<string | null>();
  const [postable, setPostable] = useState<boolean>(false);
  const [flagged, setFlagged] = useState<boolean>(false);
  const [detecting, setDetecting] = useState<boolean>(false);
  const latestChange = useRef(0);
  const { showUploadMeme, setShowUploadMeme } = useUploadMemeStore();
  const {
    formState: { errors },
    register,
    resetField,
    handleSubmit,
  } = useForm<MemeFormData>();

  const memeHandler: SubmitHandler<MemeFormData> = async (data) => {
    if (!postable) {
      toast.error('This content has been flagged as potentially explicit.');
      return;
    }

    const file = files?.[0];
    const formData = new FormData();
    formData.append(
      'file',
      file && COMPRESSIBLE.includes(file.type) ? await compressImage(file) : (file as File)
    );
    formData.append('title', data.title);
    formData.append('url', data.url!);
    formData.append('flagged', JSON.stringify(flagged));

    setUploading(true);
    setUploadFinished(false);
    try {
      const response = await submitMeme(formData);
      if (response.status === 201) {
        setTimeout(() => {
          toast.success('Successfully uploaded meme.');
          setUploadFinished(true);
          setUploading(false);
          window.location.reload();
        }, 2000);
        return;
      }

      if (response.status === 401 || response.status === 403) {
        toast.error('You must be logged in to submit a meme.');
      } else {
        toast.error(response.status === 422 ? (await response.json()).message : 'Upload failed.');
      }
      setTimeout(() => setUploading(false), 500);
    } catch (err) {
      console.log(err);
      setUploading(false);
      toast.error('Failed to upload meme.');
    }
  };

  // Picking a file takes a while, and so does downloading what checks it
  const preloadModel = () => {
    import('./IdentifyImage.tsx').then(({ loadModel }) => loadModel()).catch(() => {});
  };

  const handleChangeEvent = async ({ target }: { target: EventTarget }) => {
    const input = target as HTMLInputElement;
    const urlInput = document.getElementById('url-input-box')!;
    const fileInput = document.getElementById('file-input-box')!;

    // Forget the verdict on whatever was picked before, including one that is still on its way
    const change = ++latestChange.current;
    setFlagged(false);
    setPostable(false);
    setDetecting(false);

    if (input.name === 'url') {
      const url = input.value;
      fileInput.style.display = url ? 'none' : 'block';
      setPreviewURL(url || null);
      setPostable(url !== '');
      return;
    }

    const picked = input.files;
    if (picked && picked.length > 1) {
      if (!SUPPORTED.includes(picked[0].type)) {
        toast.error(`We do not support ${picked[0].type} files`);
        resetField('file');
      } else {
        toast.error('Cannot post more than 1 photo.');
      }
      return;
    }

    setFiles(picked);
    urlInput.style.display = picked?.length ? 'none' : 'block';
    if (!picked?.length) return;

    // Videos can't be identified
    if (VIDEOS.includes(picked[0].type)) {
      setPostable(true);
      return;
    }

    setDetecting(true);
    const { identifyImage } = await import('./IdentifyImage.tsx');
    const prediction = await identifyImage(picked[0]).finally(() => {
      if (change === latestChange.current) setDetecting(false);
    });
    if (change !== latestChange.current) return;

    const verdict = moderate(prediction);
    setPostable(verdict.postable);
    setFlagged(verdict.flagged);
  };

  return (
    <div className="flex justify-center">
      {showUploadMeme && (
        <div
          onClick={() => setShowUploadMeme()}
          className="fixed inset-0 z-10 overflow-y-auto bg-black/50 p-3 backdrop-blur-sm sm:py-16"
        >
          <div
            onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
            className={`${cardClassName} relative mx-auto max-w-xl`}
          >
            <form onSubmit={handleSubmit(memeHandler)} className="space-y-5 p-5 sm:p-8">
              <button
                onClick={() => {
                  setFiles(null);
                  setShowUploadMeme();
                }}
                type="button"
                aria-label="Close"
                className="absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-full
                  hover:bg-raised"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
              <h2 className={`${headingClassName} pr-10`}>Upload a meme</h2>

              <div>
                <label className="mb-1 block font-semibold capitalize" htmlFor="title-input">
                  title
                </label>
                <input
                  id="title-input"
                  required
                  className={inputClassName}
                  type="text"
                  {...register('title', {
                    required: true,
                    minLength: 3,
                    maxLength: MAX_TITLE_CHAR_LENGTH,
                    validate: profanityFilter,
                  })}
                />
                {errors.title?.type === 'minLength' && (
                  <span className="text-error">{'Title must be a minimum 3 characters.'}</span>
                )}
                {errors.title?.type === 'maxLength' && (
                  <span className="text-error">
                    {`Title must be a maximum of ${MAX_TITLE_CHAR_LENGTH} characters.`}
                  </span>
                )}
                {errors.title?.type === 'validate' && (
                  <span className="text-error">{'Title contains a swear word.'}</span>
                )}
              </div>

              <div id="url-input-box">
                <label className="mb-1 block font-semibold uppercase" htmlFor="url-input">
                  url
                </label>
                <input
                  id="url-input"
                  className={inputClassName}
                  type="url"
                  {...register('url', { onChange: handleChangeEvent })}
                />
              </div>

              <div id="file-input-box">
                <input
                  multiple
                  type="file"
                  accept="image/gif, image/jpg, image/jpeg, image/png, video/quicktime, video/mp4"
                  aria-label="Photo or video"
                  className="w-full cursor-pointer rounded-xl border-2 border-dashed border-edge p-4
                    text-sm text-muted file:mr-4 file:cursor-pointer file:rounded-full
                    file:bg-raised file:px-4 file:py-2 file:font-semibold file:text-ink
                    hover:border-once"
                  {...register('file')}
                  onClick={preloadModel}
                  onInput={handleChangeEvent}
                />
              </div>

              <div className="relative">
                {detecting && (
                  <div className="absolute top-2 right-1/2 text-white mix-blend-difference">
                    <FontAwesomeIcon className="fa-beat-fade" size="xl" icon={faHourglass} />
                  </div>
                )}

                {files?.length === 1 &&
                  (VIDEOS.includes(files[0].type) ? (
                    <video
                      key={files[0].name}
                      className="m-auto aspect-video h-56 sm:h-64 md:h-96"
                      controls
                    >
                      <source src={URL.createObjectURL(files[0])} type="video/mp4" />
                    </video>
                  ) : (
                    <img
                      className="mx-auto my-1 max-h-96 rounded-xl"
                      src={URL.createObjectURL(files[0])}
                      alt={files[0].name}
                    />
                  ))}
              </div>

              {previewURL && (
                <img
                  className="mx-auto my-1 max-h-96 rounded-xl"
                  src={previewURL}
                  alt="previewURL thumbnail"
                />
              )}

              <div className="flex justify-end">
                <button type="submit" className={primaryClassName}>
                  Post
                  {isUploading && <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />}
                  {uploadFinished && <FontAwesomeIcon className="ml-2" icon={faCheck} />}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UploadMeme;
