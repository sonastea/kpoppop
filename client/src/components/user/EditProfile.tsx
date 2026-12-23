import { faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { DEFAULT_PHOTO, showDefault } from 'components/Avatar';
import { useAuth } from 'contexts/AuthContext';
import { ComponentProps, FormEvent, useEffect, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { resized } from 'utils/meme';
import EditProfilePhoto from './EditProfilePhoto';
import { EditSocialLinkFormData, SocialMediaLink } from './SocialMedias';
import {
  addSocialMediaLink,
  deleteSocialMediaLink,
  fetchUserSettings,
  updateProfile,
} from './UserAPI';

const regex = new RegExp(
  'https?://(www.)?[-a-zA-Z0-9@:%._+~#=]{1,256}.[a-zA-Z0-9()]{1,6}([-a-zA-Z0-9()@:%_+.~#?&//=]*)'
);

type EditProfileFormData = {
  displayname: string;
  banner: FileList | string;
  photo: FileList | string;
  socialMedias: Array<SocialMediaLink>;
};

type EditProfileData = {
  id: number;
  username: string;
  displayname: string | undefined;
  socialMedias: Array<SocialMediaLink>;
  role: string;
  banner: string | undefined;
  photo: string | undefined;
};

const DEFAULT_BANNER = '/images/default_banner_white_1920x320.png';

const TextInput = ({ className, ...props }: ComponentProps<'input'>) => (
  <input
    type="text"
    className={`rounded-md border border-slate-400 p-1 text-sm focus-within:border-once
      focus:outline-hidden sm:text-lg ${className ?? ''}`}
    {...props}
  />
);

const buttonClassName =
  'rounded-md p-1 text-sm font-semibold shadow-xs disabled:cursor-not-allowed ' +
  'disabled:opacity-50 md:text-xl';
const primaryClassName = 'bg-once-200 text-once-800 shadow-once-400 hover:bg-once-300';
const secondaryClassName =
  'bg-slate-200 text-slate-600 shadow-slate-400 hover:bg-slate-300 hover:text-slate-800';

const EditProfile = () => {
  const { user } = useAuth();
  const [data, setData] = useState<EditProfileData>();
  const [photo, setPhoto] = useState<FileList | null>();
  const [banner, setBanner] = useState<FileList | null>();
  const [isLoading, setLoading] = useState<boolean>(true);
  const [croppedUrl, setCroppedUrl] = useState<string | null>(null);
  const [socials, setSocials] = useState<SocialMediaLink[]>([]);
  const [edittingProfilePhoto, setEdittingProfilePhoto] = useState<boolean>(false);
  const { register, handleSubmit, setValue } = useForm<EditProfileFormData>({
    defaultValues: { displayname: user?.displayname },
  });
  const {
    register: registerSocial,
    handleSubmit: handleSubmitSocial,
    formState: { errors },
  } = useForm<EditSocialLinkFormData>({});

  useEffect(() => {
    fetchUserSettings().then((d) => {
      if (d.statusCode === 403) {
        window.location.href = '/login';
      }
      setData(d);
      setSocials(d.socialMedias ?? []);
      setLoading(false);
    });
  }, []);

  const editProfileHandler: SubmitHandler<EditProfileFormData> = async (newData) => {
    const formData = new FormData();
    formData.append('displayname', newData.displayname ?? '');
    formData.append('banner', newData.banner[0]);

    if (croppedUrl && photo) {
      const file = await fetch(croppedUrl)
        .then((r) => r.blob())
        .then((blobFile) => new File([blobFile], photo[0].name, { type: photo[0].type }));

      formData.append('photo', file, photo[0].name);
    }

    await updateProfile(formData).finally(() => {
      setTimeout(() => window.location.reload(), 1000);
    });
  };

  const handleBanner = (e: FormEvent<HTMLInputElement>) => setBanner(e.currentTarget.files);
  const handlePhoto = (e: FormEvent<HTMLInputElement>) => {
    setEdittingProfilePhoto(true);
    setPhoto(e.currentTarget.files);
  };

  const cancel = () => {
    setValue('displayname', data?.displayname ?? '');
    setValue('banner', '');
    setValue('photo', '');
    setCroppedUrl(null);
    setPhoto(null);
    setBanner(null);
  };

  const addSocial: SubmitHandler<EditSocialLinkFormData> = async ({ title, url }) => {
    const formData = new FormData();
    formData.append('title', title!);
    formData.append('url', url);

    const social = await addSocialMediaLink(formData);
    if (social.uuid) setSocials((prev) => [...prev, social]);
  };

  const deleteSocial = async (uuid: string) => {
    const { success } = await deleteSocialMediaLink(uuid);
    if (success) setSocials((prev) => prev.filter((social) => social.uuid !== uuid));
  };

  if (isLoading) return null;

  const newBanner = banner?.[0];
  const newPhoto = photo?.[0];

  return (
    <div className="w-full">
      <div className="mx-auto flex h-full w-full max-w-(--breakpoint-md) justify-center">
        <form className="edit-profile mx-auto">
          <div className="w-full flex-col space-y-3 text-2xl md:text-3xl">
            <h2 className="py-3 text-center font-bold">Edit profile</h2>

            <div className="mx-2 space-y-3">
              <div className="flex w-full flex-wrap py-3 text-center">
                <img
                  className="h-40 w-full rounded-md object-cover sm:h-60 lg:h-80"
                  key={newBanner?.name}
                  src={
                    newBanner
                      ? URL.createObjectURL(newBanner)
                      : data?.banner
                        ? resized(data.banner, 1536, 640)
                        : DEFAULT_BANNER
                  }
                  alt={newBanner?.name ?? 'banner'}
                  onError={(e) => showDefault(e, DEFAULT_BANNER)}
                />
                <div className="my-2 w-full text-right">
                  <label
                    htmlFor="banner"
                    className="cursor-pointer text-once-600 hover:text-once-700"
                  >
                    Edit banner
                    <input
                      id="banner"
                      className="hidden"
                      type="file"
                      {...register('banner')}
                      onInput={handleBanner}
                    />
                  </label>
                </div>
              </div>

              <div className="flex w-full items-center justify-between">
                <img
                  className="h-24 w-24 rounded-full border border-slate-900 bg-white object-cover
                    md:h-48 md:w-48"
                  key={croppedUrl ?? newPhoto?.name}
                  src={
                    croppedUrl ??
                    (newPhoto
                      ? URL.createObjectURL(newPhoto)
                      : data?.photo
                        ? resized(data.photo, 384, 384)
                        : DEFAULT_PHOTO)
                  }
                  alt={newPhoto?.name ?? 'profile'}
                  onError={(e) => showDefault(e, DEFAULT_PHOTO)}
                />
                {newPhoto && edittingProfilePhoto && (
                  <EditProfilePhoto
                    image_src={URL.createObjectURL(newPhoto)}
                    setCroppedUrl={setCroppedUrl}
                    setPhoto={setPhoto}
                    editting={setEdittingProfilePhoto}
                  />
                )}
                <div className="py-4">
                  <label
                    htmlFor="photo"
                    className="cursor-pointer text-once-600 hover:text-once-700 md:hidden"
                  >
                    Edit
                  </label>
                  <label
                    htmlFor="photo"
                    className="hidden h-full cursor-pointer text-once-600 hover:text-once-700
                      md:block"
                  >
                    Edit profile photo
                    <input
                      id="photo"
                      className="hidden w-auto cursor-pointer"
                      type="file"
                      {...register('photo')}
                      onInput={handlePhoto}
                      onClick={(e) => (e.currentTarget.value = '')}
                    />
                  </label>
                </div>
              </div>
              <div className="flex justify-between text-sm sm:text-lg">
                <label
                  className="my-auto w-24 text-center font-semibold whitespace-nowrap md:w-48
                    md:text-xl"
                  htmlFor="displayname"
                >
                  Display Name
                </label>
                <TextInput
                  placeholder={data?.displayname}
                  className="w-1/2 text-center"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSubmit(editProfileHandler)();
                    }
                  }}
                  id="displayname"
                  {...register('displayname')}
                />
              </div>
              <div className="flex w-full justify-end space-x-2 py-2">
                <button
                  className={`${buttonClassName} ${secondaryClassName}`}
                  type="button"
                  onClick={cancel}
                >
                  Cancel
                </button>
                <button
                  className={`${buttonClassName} ${primaryClassName}`}
                  type="button"
                  onClick={handleSubmit(editProfileHandler)}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="mx-auto mt-4 flex h-3/5 w-full max-w-(--breakpoint-lg) justify-center pb-40">
        <div className="w-full sm:w-3/4">
          <form className="edit-socials">
            <h2
              className={'m-1 border-b border-slate-300 pb-3 text-2xl font-bold md:m-0 md:text-3xl'}
            >
              Social Links
              <p className="text-sm font-normal text-slate-500">
                Add up to 6 social media links to display on your profile.
              </p>
            </h2>
            <div className="m-2 flex flex-col">
              <label className="text-sm font-semibold sm:text-lg" htmlFor="social-title">
                Link title
              </label>
              <TextInput id="social-title" {...registerSocial('title')} />
              <span className="text-sm text-slate-500">Text shown for the link</span>
            </div>
            <div className="m-2 flex flex-col">
              <label className="text-sm font-semibold sm:text-lg" htmlFor="social-url">
                Link URL
              </label>
              <TextInput
                id="social-url"
                {...registerSocial('url', {
                  required: true,
                  pattern: regex,
                })}
              />
              <span className="text-sm text-slate-500">
                For example: https://twitter.com/OfficialKpoppop
              </span>
              {errors.url && (
                <span className="bg-red-300/50 p-1 align-middle text-error">
                  Please enter a URL
                </span>
              )}
            </div>
            <div className="relative border-b border-slate-300 p-2 text-right">
              <button
                type="button"
                className={`${buttonClassName} ${primaryClassName}`}
                onClick={handleSubmitSocial(addSocial)}
                disabled={socials.length >= 6}
              >
                Add
              </button>
            </div>
          </form>
          <div className="m-2 space-y-2 text-sm sm:text-lg">
            {socials.map(({ uuid, title, url }) => (
              <div className="relative rounded-md bg-gray-200 p-2" key={uuid}>
                <p className="font-semibold">{title}</p>
                <a className="text-slate-600" href={url}>
                  {url}
                </a>
                <FontAwesomeIcon
                  className="text-md absolute inset-y-0 right-2 my-auto cursor-pointer rounded-md
                    p-1 text-red-500 hover:bg-red-200/90 hover:text-red-600 sm:text-xl"
                  icon={faTrashCan}
                  onClick={() => deleteSocial(uuid)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditProfile;
