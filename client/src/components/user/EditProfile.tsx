import { faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Notice from 'components/Notice';
import useDataUrl from 'hooks/useDataUrl';
import { FormEvent, useEffect, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import {
  Card,
  ImageField,
  primaryClassName,
  secondaryClassName,
  TextField,
} from './EditProfileParts';
import EditProfilePhoto from './EditProfilePhoto';
import ProfileHeader from './ProfileHeader';
import { EditSocialLinkFormData, SocialMediaLink } from './SocialMedias';
import {
  addSocialMediaLink,
  deleteSocialMediaLink,
  fetchUser,
  fetchUserSettings,
  updateProfile,
} from './UserAPI';

const regex = new RegExp(
  'https?://(www.)?[-a-zA-Z0-9@:%._+~#=]{1,256}.[a-zA-Z0-9()]{1,6}([-a-zA-Z0-9()@:%_+.~#?&//=]*)'
);
const MAX_LINKS = 6;

type EditProfileData = {
  username: string;
  displayname?: string | null;
  banner?: string | null;
  photo?: string | null;
};

const EditProfile = () => {
  const [data, setData] = useState<EditProfileData>();
  const [hasFailed, setFailed] = useState(false);
  const [counts, setCounts] = useState<{ memes: number; likedMemes: number }>();
  const [displayname, setDisplayname] = useState('');
  const [banner, setBanner] = useState<File>();
  const [photo, setPhoto] = useState<File>();
  const [cropping, setCropping] = useState<File>();
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing');
  const [socials, setSocials] = useState<SocialMediaLink[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<EditSocialLinkFormData>({ defaultValues: { title: '', url: '' } });
  const bannerUrl = useDataUrl(banner);
  const photoUrl = useDataUrl(photo);

  const isFull = socials.length >= MAX_LINKS;
  const newLink = { uuid: 'new', ...watch() };
  const hasNewLink = !isFull && regex.test(newLink.url);

  useEffect(() => {
    fetchUserSettings()
      .then((d) => {
        if (d.statusCode === 403) {
          window.location.href = '/login';
          return;
        }
        if (!d.username) throw new Error(d.message);
        setData(d);
        setDisplayname(d.displayname ?? '');
        setSocials(d.socialMedias ?? []);
        // Only for the preview, which is fine without them
        fetchUser(d.username).then(
          ({ _count }) => setCounts(_count),
          () => {}
        );
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!bannerUrl && !photoUrl) return;
    // The preview can be out of sight on a phone
    const { matches } = window.matchMedia('(prefers-reduced-motion: reduce)');
    window.scrollTo({ top: 0, behavior: matches ? 'auto' : 'smooth' });
  }, [bannerUrl, photoUrl]);

  const addSocial: SubmitHandler<EditSocialLinkFormData> = async ({ title, url }) => {
    const formData = new FormData();
    formData.append('title', title!);
    formData.append('url', url);

    const social = await addSocialMediaLink(formData);
    if (social.uuid) {
      setSocials((prev) => [...prev, social]);
      reset();
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('displayname', displayname);
    if (banner) formData.append('banner', banner);
    if (photo) formData.append('photo', photo);

    setStatus('saving');
    try {
      const saved = await updateProfile(formData);
      if (saved.statusCode) throw new Error(saved.message);
      // It's in the preview, and reloading would lose it
      if (hasNewLink) await addSocial(newLink);
      setStatus('saved');
      setTimeout(() => window.location.reload(), 1000);
    } catch {
      setStatus('editing');
      toast.error('Unable to save your profile. Please try again.');
    }
  };

  const cancel = () => {
    setDisplayname(data?.displayname ?? '');
    setBanner(undefined);
    setPhoto(undefined);
    reset();
  };

  const deleteSocial = async (uuid: string) => {
    const { success } = await deleteSocialMediaLink(uuid);
    if (success) setSocials((prev) => prev.filter((social) => social.uuid !== uuid));
  };

  if (hasFailed) return <Notice message="Unable to load your settings. Please try again later." />;

  const isChanged =
    !!data && (!!banner || !!photo || hasNewLink || displayname !== (data.displayname ?? ''));

  return (
    <div className="w-full pb-20" aria-busy={!data}>
      <h1 className="sr-only">Edit profile</h1>
      <div className="relative mx-auto w-full max-w-(--breakpoint-2xl)">
        <div inert>
          <ProfileHeader
            profile={
              data && {
                username: data.username,
                displayname,
                banner: bannerUrl ?? data.banner,
                photo: photoUrl ?? data.photo,
                socialMedias: hasNewLink ? [...socials, newLink] : socials,
                _count: counts,
              }
            }
          />
        </div>
        <p
          role="status"
          className={`absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-semibold shadow-xs
            transition-colors duration-200 ${
              isChanged ? 'bg-once-800 text-white' : 'bg-white text-slate-600'
            }`}
        >
          {isChanged ? 'Preview, not saved yet' : 'Preview'}
        </p>
      </div>

      {data && (
        <div
          className="mx-auto grid w-full max-w-(--breakpoint-lg) items-start gap-4 px-3
            lg:grid-cols-2 lg:gap-6"
        >
          <Card title="Your profile" description="See your changes above before you save them.">
            <form onSubmit={save}>
              <fieldset className="min-w-0 space-y-5" disabled={status !== 'editing'}>
                <TextField
                  id="displayname"
                  label="Display Name"
                  hint={`Shown instead of ${data.username}`}
                  value={displayname}
                  onChange={(e) => setDisplayname(e.target.value)}
                />
                <ImageField
                  id="photo"
                  name="photo"
                  hint="Cropped to a circle"
                  file={photo}
                  onPick={setCropping}
                />
                <ImageField
                  id="banner"
                  name="banner"
                  hint="Wide images fit best"
                  file={banner}
                  onPick={setBanner}
                />
                <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
                  <button className={secondaryClassName} type="button" onClick={cancel}>
                    Cancel
                  </button>
                  <button className={primaryClassName} type="submit">
                    {{ editing: 'Save', saving: 'Saving…', saved: 'Saved!' }[status]}
                  </button>
                </div>
              </fieldset>
            </form>
          </Card>

          <Card
            title="Social Links"
            description={`Add up to ${MAX_LINKS} links to your profile. These save right away.`}
          >
            {socials.length > 0 && (
              <ul className="mb-5 space-y-2">
                {socials.map(({ uuid, title, url }) => (
                  <li
                    className="flex items-center justify-between gap-2 rounded-md bg-gray-100 py-2
                      pr-2 pl-3"
                    key={uuid}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{title}</p>
                      <a
                        className="block truncate text-sm text-slate-600 hover:underline"
                        href={url}
                      >
                        {url}
                      </a>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${title || url}`}
                      className="shrink-0 rounded-md px-3 py-2 text-red-600 hover:bg-red-100"
                      onClick={() => deleteSocial(uuid)}
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {isFull ? (
              <p className="text-sm text-slate-500">Remove a link to add another one.</p>
            ) : (
              <form className="space-y-5" onSubmit={handleSubmit(addSocial)}>
                <TextField
                  id="social-title"
                  label="Link title"
                  hint="Text shown for the link"
                  {...register('title')}
                />
                <TextField
                  id="social-url"
                  label="Link URL"
                  hint="For example: https://twitter.com/OfficialKpoppop"
                  error={errors.url && 'Please enter a URL'}
                  {...register('url', { required: true, pattern: regex })}
                />
                <div className="text-right">
                  <button type="submit" className={primaryClassName}>
                    Add
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {cropping && (
        <EditProfilePhoto
          file={cropping}
          onCancel={() => setCropping(undefined)}
          onApply={(cropped) => {
            setPhoto(cropped);
            setCropping(undefined);
          }}
        />
      )}
    </div>
  );
};

export default EditProfile;
