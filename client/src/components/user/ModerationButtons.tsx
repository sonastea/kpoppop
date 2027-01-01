import Icon from 'components/Icon';
import { IconBan, IconShieldMinus, IconShieldPlus, IconUserCheck } from 'components/icons';
import { IUserProps } from 'components/meme/InteractiveComments';
import { MenuItemProps } from 'components/PopoverMenu';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { ComponentType, lazy, Suspense, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { create } from 'zustand';
import { banUser, modUser, unbanUser, unmodUser } from './UserAPI';

const ConfirmDialog = lazy(() => import('components/ConfirmDialog'));

type Question = {
  label: string;
  title: string;
  warning: string;
  isHarmless?: boolean;
  confirm: () => Promise<void>;
};

type Changes = { status?: string; isModded?: boolean };

/** What was done to users, by their id. They can be in several places on a page. */
export const useModerationChanges = create<Record<number, Changes>>(() => ({}));

const remember = (id: number, change: Changes) =>
  useModerationChanges.setState((all) => ({ [id]: { ...all[id], ...change } }));

export const useModeration = (target: IUserProps) => {
  const changes = useModerationChanges((changes) => changes[target.id]);
  const status = changes?.status ?? target.status;
  const isModded = changes?.isModded ?? isModerator(target);
  const [question, setQuestion] = useState<Question>();
  const name = `@${target.username}`;

  const run = async (action: typeof banUser, onSuccess: () => void) => {
    const data = await action({ userId: target.id });
    if (!data.id) throw new Error(data.message);
    onSuccess();
  };

  return {
    targetId: target.id,
    status,
    isModded,
    ban: () =>
      setQuestion({
        label: 'Ban',
        title: `Ban ${name}?`,
        warning: 'They won’t be able to use their account until somebody unbans them.',
        confirm: () => run(banUser, () => remember(target.id, { status: 'BANNED' })),
      }),
    unban: () =>
      run(unbanUser, () => remember(target.id, { status: 'ACTIVE' })).catch(() =>
        toast.error(`Unable to unban ${name}. Please try again.`)
      ),
    mod: () =>
      setQuestion({
        label: 'Make moderator',
        title: `Make ${name} a moderator?`,
        warning: 'They’ll be able to hide posts and to ban people.',
        isHarmless: true,
        confirm: () => run(modUser, () => remember(target.id, { isModded: true })),
      }),
    unmod: () =>
      setQuestion({
        label: 'Remove as moderator',
        title: `Remove ${name} as moderator?`,
        warning: 'They’ll no longer be able to moderate.',
        confirm: () => run(unmodUser, () => remember(target.id, { isModded: false })),
      }),
    /** Render this next to the buttons, not inside of what closes with them. */
    dialog: question && (
      <Suspense>
        <ConfirmDialog
          title={question.title}
          label={question.label}
          pendingLabel="Saving…"
          isDanger={!question.isHarmless}
          confirm={question.confirm}
          failed="That didn’t work. Please try again."
          onClose={() => setQuestion(undefined)}
        >
          <p className="text-muted">{question.warning}</p>
        </ConfirmDialog>
      </Suspense>
    ),
  };
};

type ModerationButtonsProps = {
  moderation: ReturnType<typeof useModeration>;
  Item: ComponentType<MenuItemProps>;
};

/** Shows only what the API lets the viewer do. */
const ModerationButtons = ({ moderation, Item }: ModerationButtonsProps) => {
  const { targetId, status, isModded, ban, unban, mod, unmod } = moderation;
  const { user } = useAuth();

  if (!isModerator(user) || user?.id === targetId) return null;

  return (
    <>
      {status === 'BANNED' ? (
        <Item icon={<Icon icon={IconUserCheck} />} onClick={unban}>
          Unban
        </Item>
      ) : (
        <Item icon={<Icon icon={IconBan} />} className="text-error" onClick={ban}>
          Ban
        </Item>
      )}
      {user?.role === 'ADMIN' && (
        <Item
          icon={<Icon icon={isModded ? IconShieldMinus : IconShieldPlus} />}
          onClick={isModded ? unmod : mod}
        >
          {isModded ? 'Remove as moderator' : 'Make moderator'}
        </Item>
      )}
    </>
  );
};

export default ModerationButtons;
