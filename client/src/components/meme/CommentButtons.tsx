import { faEdit, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faTrashCan as fasTrashCan, IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { lazy, MouseEvent, Ref, Suspense, useRef, useState } from 'react';
import { toast } from 'react-toastify/unstyled';
import { deleteComment, toggleMemeComment } from './MemeAPI';

const ConfirmDialog = lazy(() => import('components/ConfirmDialog'));

type CommentButtonProps = {
  ref?: Ref<HTMLButtonElement>;
  icon: IconDefinition;
  highlighted?: boolean;
  isDanger?: boolean;
  onClick: (e: MouseEvent) => void;
  children: string;
};

const CommentButton = (props: CommentButtonProps) => {
  const { ref, icon, highlighted, isDanger, onClick, children } = props;
  return (
    <button
      ref={ref}
      type="button"
      className={`${highlighted ? 'text-error' : 'text-muted'} flex min-h-8 items-center gap-1.5
        rounded-full px-2 text-sm font-medium whitespace-nowrap transition-colors duration-150
        hover:bg-raised active:bg-line ${isDanger ? 'hover:text-error' : 'hover:text-ink'}`}
      onClick={onClick}
    >
      <FontAwesomeIcon icon={icon} />
      {children}
    </button>
  );
};

type CommentButtonsProps = {
  commentId: number;
  isAuthor: boolean;
  editButtonRef: Ref<HTMLButtonElement>;
  onEdit: () => void;
  onDelete: () => void;
};

const CommentButtons = (props: CommentButtonsProps) => {
  const { commentId, isAuthor, editButtonRef, onEdit, onDelete } = props;
  const { user } = useAuth();
  const [isActive, setActive] = useState(true);
  const [isDeleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    const data = await deleteComment(commentId);
    if (!data.id) throw new Error();
  };

  /** Doing it again undoes it, so not for a double click. */
  const isRemoving = useRef(false);
  const handleRemove = async ({ detail }: MouseEvent) => {
    // `detail` is 2 for the second click of a double one, which can be after the API responded
    if (isRemoving.current || detail > 1) return;
    isRemoving.current = true;
    try {
      const data = await toggleMemeComment(commentId);
      if (!data.id) throw new Error();
      setActive(data.active);
    } catch {
      toast.error('Unable to change this comment. Please try again.');
    }
    isRemoving.current = false;
  };

  if (!isAuthor && !isModerator(user)) return null;

  return (
    <div className="mt-2 ml-11 flex flex-wrap gap-2">
      {isAuthor ? (
        <>
          <CommentButton isDanger icon={faTrashCan} onClick={() => setDeleting(true)}>
            Delete
          </CommentButton>
          <CommentButton ref={editButtonRef} icon={faEdit} onClick={onEdit}>
            Edit
          </CommentButton>
          <Suspense>
            {isDeleting && (
              <ConfirmDialog
                title="Delete your comment?"
                label="Delete"
                pendingLabel="Deleting…"
                confirm={handleDelete}
                failed="Couldn’t delete your comment. Please try again."
                onClose={() => setDeleting(false)}
                onConfirmed={onDelete}
              >
                <p className="text-muted">You can’t get it back afterwards.</p>
              </ConfirmDialog>
            )}
          </Suspense>
        </>
      ) : (
        <CommentButton
          isDanger
          icon={isActive ? faTrashCan : fasTrashCan}
          highlighted={!isActive}
          onClick={handleRemove}
        >
          {isActive ? 'Remove' : 'Removed'}
        </CommentButton>
      )}
    </div>
  );
};

export default CommentButtons;
