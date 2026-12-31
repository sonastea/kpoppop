import { useAutoAnimate } from '@formkit/auto-animate/react';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Notice from 'components/Notice';
import { primaryClassName, secondaryClassName } from 'components/styles';
import { useAuth } from 'contexts/AuthContext';
import useDataUrl from 'hooks/useDataUrl';
import useDelay from 'hooks/useDelay';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import { isFocusLost } from 'utils/focus';
import { MAX_UPLOAD_SIZE, tooBigGif } from 'utils/meme';
import { listMotion, smoothly } from 'utils/motion';
import { toastOnNextPage } from 'utils/nextPageToast';
import { Card, ImageField, TextField } from './EditProfileParts';
import EditProfilePhoto from './EditProfilePhoto';
import ProfileHeader from './ProfileHeader';
import SeenSetting from './SeenSetting';
import { EditSocialLinkFormData, SocialMediaLink } from './SocialMedias';
import {
  addSocialMediaLink,
  deleteSocialMediaLink,
  fetchUser,
  fetchUserSettings,
  updateProfile,
} from './UserAPI';

const regex = new RegExp(
  '^\\s*https?://(www.)?[-a-zA-Z0-9@:%._+~#=]{1,256}.[a-zA-Z0-9()]{1,6}([-a-zA-Z0-9()@:%_+.~#?&//=]*)'
);
const MAX_LINKS = 6;
/** The widest it's shown. */
const BANNER_WIDTH = 1920;

/** Compressing a GIF would only leave its first frame. */
const smallBanner = async (banner: File) => {
  if (banner.type === 'image/gif') return banner;
  const { compressImage } = await import('components/meme/CompressImage');
  return compressImage(banner, BANNER_WIDTH);
};

type EditProfileData = {
  username: string;
  displayname?: string | null;
  banner?: string | null;
  photo?: string | null;
  /** The ones it had when this page opened. */
  socialMedias?: SocialMediaLink[] | null;
  showSeen?: boolean;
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
  const [isAdding, setAdding] = useState(false);
  const removing = useRef(new Set<string>());
  const delay = useDelay();
  const { user, updateUser } = useAuth();
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<EditSocialLinkFormData>({ defaultValues: { title: '', url: '' } });
  const [socialsRef] = useAutoAnimate<HTMLUListElement>(listMotion);
  const bannerUrl = useDataUrl(banner);
  const photoUrl = useDataUrl(photo);

  /** What changes while it's being saved would be lost. */
  const isLocked = status !== 'editing';
  const isFull = socials.length >= MAX_LINKS;
  const newLink = { uuid: 'new', ...watch() };
  const hasNewLink = !isFull && regex.test(newLink.url);

  useEffect(() => {
    fetchUserSettings()
      .then((d) => {
        if (d.statusCode === 403) {
          delay(() => (window.location.href = '/login'), 0);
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
    window.scrollTo({ top: 0, behavior: smoothly() });
  }, [bannerUrl, photoUrl]);

  /** Whether it worked. */
  const addSocial = async ({ title, url }: EditSocialLinkFormData) => {
    const formData = new FormData();
    formData.append('title', title!);
    formData.append('url', url.trim());

    const social = await addSocialMediaLink(formData).catch(() => undefined);
    if (!social?.uuid) return false;
    hasAdded.current = true;
    setSocials((prev) => [...prev, social]);
    reset();
    return true;
  };

  const submitSocial: SubmitHandler<EditSocialLinkFormData> = async (link) => {
    if (isAdding || isLocked) return;
    setAdding(true);
    if (!(await addSocial(link))) toast.error('Unable to add your link. Please try again.');
    setAdding(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (isAdding || isLocked) return;
    setStatus('saving');
    try {
      const formData = new FormData();
      formData.append('displayname', displayname);
      if (banner) formData.append('banner', await smallBanner(banner));
      if (photo) formData.append('photo', photo);

      const saved = await updateProfile(formData);
      if (saved.statusCode === 413 || saved.statusCode === 422) {
        setStatus('editing');
        toast.error(
          saved.statusCode === 413 ? 'Pictures can be at most 2 MB each.' : saved.message
        );
        return;
      }
      if (saved.statusCode) throw new Error(saved.message);
      // Also shown in the nav, which is all that is left of this page when they go to another one
      const profile = saved.user ?? saved;
      if (user?.id) updateUser({ ...user, displayname: profile.displayname, photo: profile.photo });
      // It's in the preview, and reloading would lose it
      if (hasNewLink && !(await addSocial(newLink))) {
        setStatus('editing');
        toast.error('Your profile is saved, but not your new link. Please try again.');
        return;
      }
      setStatus('saved');
      // Not when they're on another page by now, which would lose what they do there
      delay(() => {
        toastOnNextPage('Your profile is saved.');
        window.location.reload();
      }, 1000);
    } catch {
      setStatus('editing');
      toast.error('Unable to save your profile. Please try again.');
    }
  };

  const pickBanner = (file: File) => {
    // Only the others get smaller
    if (file.type === 'image/gif' && file.size > MAX_UPLOAD_SIZE) toast.error(tooBigGif(file));
    else setBanner(file);
  };

  // The form is gone after the last one that fits
  const hasAdded = useRef(false);
  useEffect(() => {
    if (hasAdded.current && isFull && isFocusLost())
      document.querySelector<HTMLElement>('[data-links] > :last-child button')?.focus();
    hasAdded.current = false;
  }, [socials]);

  const cancel = () => {
    if (isLocked) return;
    setDisplayname(data?.displayname ?? '');
    setBanner(undefined);
    setPhoto(undefined);
    reset();
  };

  const deleteSocial = async (uuid: string, item: HTMLElement) => {
    if (removing.current.has(uuid)) return;
    removing.current.add(uuid);
    const response = await deleteSocialMediaLink(uuid).catch(() => undefined);
    removing.current.delete(uuid);
    if (!response?.success) {
      toast.error('Unable to remove your link. Please try again.');
      return;
    }
    const hadFocus = item.contains(document.activeElement);
    // It's still there while it fades out
    item.inert = true;
    setSocials((prev) => prev.filter((social) => social.uuid !== uuid));
    if (!hadFocus) return;
    const others = [...item.parentElement!.children].filter(
      (other) => !(other as HTMLElement).inert
    );
    const isAfter = (other: Element) =>
      item.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
    const next = others.find(isAfter) ?? others[others.length - 1];
    (next?.querySelector('button') ?? document.getElementById('social-title'))?.focus();
  };

  if (hasFailed)
    return (
      <Notice
        title="Your settings won’t load"
        text="Check your connection, or try again in a moment."
      />
    );

  const isChanged =
    !!data && (!!banner || !!photo || hasNewLink || displayname !== (data.displayname ?? ''));

  return (
    <div className="min-h-screen-mobile w-full md:border-r" aria-busy={!data}>
      <h1 className="sr-only">Edit profile</h1>
      <div className="relative w-full">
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
          className={`absolute top-3 right-3 rounded-photocard px-3 py-1 text-xs font-semibold
            transition-colors duration-200 ${
              isChanged ? 'bg-primary text-on-primary' : 'bg-card text-muted'
            }`}
        >
          {status === 'saved' ? 'Saved' : isChanged ? 'Preview, not saved yet' : 'Preview'}
        </p>
      </div>

      {data && (
        <div className="-mt-6 grid w-full max-lg:divide-y sm:-mt-8 lg:grid-cols-2 lg:divide-x">
          <Card title="Your profile" description="See your changes above before you save them.">
            <form onSubmit={save}>
              {/* Nothing is `disabled` while saving, which would drop the focus */}
              <div className="space-y-5">
                <TextField
                  id="displayname"
                  label="Display name"
                  hint={`Shown instead of ${data.username}`}
                  readOnly={isLocked}
                  value={displayname}
                  onChange={(e) => setDisplayname(e.target.value)}
                />
                <ImageField
                  id="photo"
                  name="photo"
                  hint="Cropped to a circle"
                  file={photo}
                  isLocked={isLocked}
                  onPick={setCropping}
                />
                <ImageField
                  id="banner"
                  name="banner"
                  hint="Wide images fit best"
                  file={banner}
                  isLocked={isLocked}
                  onPick={pickBanner}
                />
                <div className="flex justify-end gap-2 border-t pt-4">
                  <button
                    className={secondaryClassName}
                    type="button"
                    aria-disabled={isLocked}
                    onClick={cancel}
                  >
                    Cancel
                  </button>
                  <button className={primaryClassName} type="submit" aria-disabled={isLocked}>
                    {{ editing: 'Save', saving: 'Saving…', saved: 'Saved' }[status]}
                    {status === 'saved' && (
                      <FontAwesomeIcon className="ml-2 animate-pop" icon={faCheck} />
                    )}
                  </button>
                </div>
              </div>
            </form>
          </Card>

          <Card
            title="Social links"
            description={`Up to ${MAX_LINKS}. Added and removed links are saved right away.`}
          >
            {socials.length > 0 && (
              <ul ref={socialsRef} data-links className="mb-5 space-y-2">
                {socials.map(({ uuid, title, url }) => (
                  <li
                    className={`flex items-center justify-between gap-2 rounded-photocard bg-raised
                    py-2 pr-2 pl-3
                    ${data.socialMedias?.some((s) => s.uuid === uuid) ? '' : 'animate-fade'}`}
                    key={uuid}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{title}</p>
                      <a className="block truncate text-sm text-muted hover:underline" href={url}>
                        {url}
                      </a>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${title || url}`}
                      className="shrink-0 rounded-full px-3 py-2 text-error transition-colors
                        duration-150 hover:bg-card"
                      onClick={(e) => deleteSocial(uuid, e.currentTarget.closest('li')!)}
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {isFull ? (
              <p className="text-sm text-muted">Remove a link to add another one.</p>
            ) : (
              <form className="space-y-5" onSubmit={handleSubmit(submitSocial)}>
                <TextField
                  id="social-title"
                  label="Link title"
                  hint="Text shown for the link"
                  // It's emptied afterwards
                  readOnly={isAdding || isLocked}
                  {...register('title')}
                />
                <TextField
                  id="social-url"
                  label="Link URL"
                  hint="For example: https://twitter.com/OfficialKpoppop"
                  error={errors.url && 'Enter a link, like https://example.com'}
                  readOnly={isAdding || isLocked}
                  {...register('url', { required: true, pattern: regex })}
                />
                <div className="text-right">
                  <button
                    type="submit"
                    className={primaryClassName}
                    aria-disabled={isAdding || isLocked}
                  >
                    {isAdding ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
      {/* The API can be older than this page */}
      {data?.showSeen !== undefined && (
        <div className="border-t">
          <SeenSetting initial={data.showSeen} />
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
