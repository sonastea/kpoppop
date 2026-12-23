import { faCheck, faHourglass, faSpinner, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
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
  const filter = [
    'image/gif',
    'image/png',
    'image/jpg',
    'image/jpeg',
    'video/quicktime',
    'video/mp4',
  ];

  const TypeSkipCompress = ['video/quicktime', 'video/mp4', 'image/gif'];

  const memeHandler: SubmitHandler<MemeFormData> = async (data) => {
    const formData = new FormData();
    if (files && files.length > 0) {
      let compressed: File;
      if (TypeSkipCompress.includes(files[0].type)) {
        compressed = files[0];
      } else {
        compressed = await compressImage(files[0]);
      }
      formData.append('file', compressed);
    } else {
      formData.append('file', files?.[0] as File);
    }

    formData.append('title', data.title);
    formData.append('url', data.url!);
    formData.append('flagged', JSON.stringify(flagged));

    if (!postable) toast.error('This content has been flagged as potentially explicit.');

    if (postable) {
      setUploading(true);
      setUploadFinished(false);
      submitMeme(formData)
        .then((response) => {
          if (response.status === 400) {
            setTimeout(() => {
              toast.error('Upload failed.');
              setUploadFinished(false);
              setUploading(false);
            }, 500);
          }
          if (response.status === 422) {
            return response.json().then((data) => {
              setTimeout(() => {
                toast.error(data.message);
                setUploadFinished(false);
                setUploading(false);
              }, 500);
            });
          }
          if (response.status >= 401 && response.status < 600) {
            toast.error(
              response.status === 401 || response.status === 403
                ? 'You must be logged in to submit a meme.'
                : 'Upload failed.'
            );
            setTimeout(() => {
              setUploadFinished(false);
              setUploading(false);
            }, 500);
          }
          if (response.status === 201) {
            setTimeout(() => {
              toast.success('Successfully uploaded meme.');
              setUploadFinished(true);
              setUploading(false);
              window.location.reload();
            }, 2000);
          }
        })
        .catch((err) => {
          console.log(err);
          setUploading(false);
          toast.error('Failed to upload meme.');
        });
    }
  };

  const handleChangeEvent = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const urlInput = document.getElementById('url-input-box')!;
    const fileInput = document.getElementById('file-input-box')!;

    // Forget the verdict on whatever was picked before, including one that is still on its way
    const change = ++latestChange.current;
    setFlagged(false);
    setPostable(false);
    setDetecting(false);

    if (e.target.files?.length === 1) setFiles(e.target.files); // UploadMeme Image Preview

    if (e.target.files && e.target.files.length > 1) {
      if (!filter.some((format) => e.target.files?.[0].type.includes(format))) {
        toast.error('We do not support ' + e.target.files[0].type + ' files');
        resetField('file');
        return;
      }
      toast.error('Cannot post more than 1 photo.');
      setPostable(false);
      return;
    } else if (e.target.files?.length === 1) {
      // Skip identifying video formats and just set postable to true.
      if (e.target.files[0].type.match('^video/(quicktime|mp4)$')) {
        setPostable(true);
        return;
      }
      setDetecting(true);
      const { identifyImage } = await import('./IdentifyImage.tsx');
      const prediction = await identifyImage(e.target.files[0]).finally(() => {
        if (change === latestChange.current) setDetecting(false);
      });
      if (change !== latestChange.current) return;

      const verdict = moderate(prediction);
      setPostable(verdict.postable);
      setFlagged(verdict.flagged);
    }

    switch (e.target?.name) {
      case 'url':
        if (e.target.value !== '') {
          fileInput.style.display = 'none';
          setPreviewURL(e.target.value);
          setPostable(true);
        } else {
          fileInput.style.display = 'block';
          setPreviewURL(null);
          setPostable(false);
        }
        break;

      case 'file':
        if (e.target.files?.length !== 0) {
          urlInput.style.display = 'none';
        } else {
          urlInput.style.display = 'block';
          setPostable(false);
        }
        setFiles(e.target.files);
        break;
      default:
        setPostable(false);
        break;
    }
  };

  return (
    <div className="flex justify-center">
      {/* <button
        onClick={() => setShowUploadMeme()}
        type="button"
        className="duration-400 z-10 m-4 overflow-hidden whitespace-pre rounded-md border-once-400
          bg-once-400 p-2 font-semibold text-gray-900 transition hover:bg-once"
      >
        Submit a post
      </button> */}

      {showUploadMeme && (
        <div
          onClick={() => setShowUploadMeme()}
          className="fixed inset-0 z-10 flex min-h-screen w-full justify-center backdrop-blur-sm"
        >
          <div
            onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
            className="absolute inset-x-0 top-10 m-0.5 rounded border border-gray-300 bg-white
              shadow-md shadow-once-400/50 sm:inset-x-auto sm:m-0 sm:w-1/2 md:top-20"
          >
            <form onSubmit={handleSubmit(memeHandler)} className="space-y-5 p-8">
              <button
                onClick={() => {
                  setFiles(null);
                  setShowUploadMeme();
                }}
                type="button"
                className="absolute top-0 right-2 p-2"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
              <h2 className="mb-10 text-xl font-bold text-gray-900">Submit to kpoppop</h2>

              <div>
                <label className="mb-1 block font-semibold text-gray-800" htmlFor="title-input">
                  title
                </label>
                <input
                  id="title-input"
                  required
                  className="label-outline w-full appearance-none border border-gray-300 px-1
                    focus-within:border-once focus:outline-hidden"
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
                <label className="mb-1 block font-semibold text-gray-800" htmlFor="url-input">
                  url
                </label>
                <input
                  id="url-input"
                  className="w-full border border-gray-300 px-1 focus-within:border-once
                    focus:outline-hidden"
                  type="url"
                  {...register('url', { onChange: handleChangeEvent })}
                />
              </div>

              <div id="file-input-box">
                <input
                  multiple
                  type="file"
                  accept="image/gif, image/jpg, image/jpeg, image/png, video/quicktime, video/mp4"
                  className="w-full"
                  {...register('file')}
                  onInput={handleChangeEvent}
                />
              </div>

              <div className="relative">
                {detecting && (
                  <div className="absolute top-2 right-1/2 text-white mix-blend-difference">
                    <FontAwesomeIcon className="fa-beat-fade" size="xl" icon={faHourglass} />
                  </div>
                )}

                {files &&
                  files.length <= 1 &&
                  Array.from(files).map((file) => {
                    switch (file.type) {
                      case 'video/mp4':
                      case 'video/quicktime':
                        return (
                          <video
                            key={file.name}
                            className="m-auto aspect-video h-56 sm:h-64 md:h-96"
                            controls
                          >
                            <source src={URL.createObjectURL(file)} type="video/mp4" />
                          </video>
                        );

                      default:
                        return (
                          <img
                            className="mx-auto my-1 max-h-96 flex-initial"
                            key={file.name}
                            src={URL.createObjectURL(file)}
                            alt={file.name}
                          />
                        );
                    }
                  })}
              </div>

              {previewURL && (
                <img
                  className="mx-auto my-1 max-h-96 flex-initial"
                  src={previewURL}
                  alt="previewURL thumbnail"
                />
              )}

              <div className="flex justify-center">
                <button
                  type="submit"
                  className="z-10 rounded-md border-once-400 bg-once-400 p-2 font-semibold
                    text-gray-900 transition duration-400 hover:bg-once"
                >
                  Post
                  {isUploading && <FontAwesomeIcon className="ml-2" icon={faSpinner} spin />}
                  {uploadFinished && (
                    <FontAwesomeIcon className="ml-2 text-green-600" icon={faCheck} />
                  )}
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
