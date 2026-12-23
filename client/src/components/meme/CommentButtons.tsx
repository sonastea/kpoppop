import { faEdit, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faTrashCan as fasTrashCan, IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { useState } from 'react';
import { deleteComment, toggleMemeComment } from './MemeAPI';

type CommentButtonProps = {
  label: string;
  icon: IconDefinition;
  highlighted?: boolean;
  onClick: () => void;
  children: string;
};

const CommentButton = ({ label, icon, highlighted, onClick, children }: CommentButtonProps) => (
  <div
    className={`${highlighted ? 'text-red-500' : ''} mx-2 flex space-x-1 hover:text-red-500
      focus-visible:outline-offset-2`}
    role="button"
    aria-label={label}
    onClick={onClick}
    tabIndex={0}
  >
    <FontAwesomeIcon className="my-auto text-sm" icon={icon} />
    <div className="my-auto whitespace-nowrap">{children}</div>
  </div>
);

type CommentButtonsProps = {
  commentId: number;
  isAuthor: boolean;
  isEditing: boolean;
  onToggleEdit: () => void;
  onDelete: () => void;
};

const CommentButtons = (props: CommentButtonsProps) => {
  const { commentId, isAuthor, isEditing, onToggleEdit, onDelete } = props;
  const { user } = useAuth();
  const [isActive, setActive] = useState(true);

  const handleDelete = async () => {
    const data = await deleteComment(commentId);
    if (data.id) onDelete();
  };

  const handleRemove = async () => {
    const data = await toggleMemeComment(commentId);
    if (data.id) setActive(data.active);
  };

  if (!isAuthor && !isModerator(user)) return null;

  return (
    <div className="flex flex-wrap justify-center overflow-auto p-1">
      {isAuthor ? (
        <>
          <CommentButton label="delete-comment" icon={faTrashCan} onClick={handleDelete}>
            Delete
          </CommentButton>
          <CommentButton
            label="edit-comment"
            icon={faEdit}
            highlighted={isEditing}
            onClick={onToggleEdit}
          >
            {isEditing ? 'Cancel' : 'Edit'}
          </CommentButton>
        </>
      ) : (
        <CommentButton
          label="remove-comment"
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
