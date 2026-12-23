import { faEdit, faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { deleteComment } from './MemeAPI';

const CommentButtons = (props: {
  commentId: number;
  isEditing: boolean;
  onToggleEdit: () => void;
  onDelete: () => void;
}) => {
  const handleDeleteComment = async () => {
    await deleteComment(props.commentId).then((data) => {
      if (data.id) props.onDelete();
    });
  };

  return (
    <div className="flex flex-wrap justify-center overflow-auto p-1">
      <div
        className="mx-2 flex space-x-1 hover:text-red-500"
        role="button"
        aria-label="delete-comment"
        onClick={handleDeleteComment}
        tabIndex={0}
      >
        <FontAwesomeIcon className="my-auto text-sm" icon={faTrashCan} />
        <div className="my-auto whitespace-nowrap">Delete</div>
      </div>
      <div
        className="mx-2 flex space-x-1 hover:text-red-500"
        role="button"
        aria-label="edit-comment"
        onClick={props.onToggleEdit}
        tabIndex={0}
      >
        <FontAwesomeIcon className="my-auto text-sm" icon={faEdit} />
        <div className={`${props.isEditing ? 'text-red-500' : ''} my-auto whitespace-nowrap`}>
          {props.isEditing ? 'Cancel' : 'Edit'}
        </div>
      </div>
    </div>
  );
};
export default CommentButtons;
