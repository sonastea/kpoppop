import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Description, Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import useReportCommentStore from 'hooks/useReportComment';
import { useRef, useState } from 'react';
import { SubmitHandler, useForm } from 'react-hook-form';
import { toast } from 'react-toastify/unstyled';
import { reportComment } from './UserAPI';

type ReportCommentData = {
  description: string;
};

const ReportCommentModal = () => {
  const [responseMsg, setResponseMsg] = useState<string>('');
  const [reported, setReported] = useState<boolean>(false);
  const { commentId, reportingComment } = useReportCommentStore();
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const {
    reset,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReportCommentData>();

  const handleReportComment: SubmitHandler<ReportCommentData> = async (data) => {
    if (commentId === null) return;
    setReported(true);

    // The modal can be closed, or opened for another comment, while the report is being sent
    const isStillOpen = () => useReportCommentStore.getState().commentId === commentId;

    await reportComment(commentId, data.description)
      .then((data) => {
        if (!isStillOpen()) return;
        if (data.statusCode === 403) {
          toast.error('You must be logged in to do that!');
          closeModal();
        } else {
          setResponseMsg(data.message);
        }
      })
      .finally(() => {
        if (isStillOpen()) closeTimer.current = setTimeout(closeModal, 10000);
      });
  };

  const closeModal = () => {
    clearTimeout(closeTimer.current);
    reportingComment(null);
    setReported(false);
    setResponseMsg('');
    reset({ description: '' });
  };

  return (
    <Dialog open={commentId !== null} onClose={closeModal} className="relative z-100">
      <div className="fixed inset-0 bg-black/30" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center">
        <DialogPanel className="w-full rounded-md bg-gray-200 p-6 md:w-3/4">
          <button
            aria-label="Report comment"
            onClick={closeModal}
            type="button"
            className="fixed right-6 md:right-[15%]"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <DialogTitle className="text-2xl">Report comment</DialogTitle>
          <div className="p-4" />

          {reported ? (
            <>
              <p className="mb-4 border-b border-once-300 pb-2 text-center text-sm font-bold">
                {responseMsg}
              </p>
              <Description className="text-center">
                Thanks for helping and providing fellow kpoppers with a clean, fun, and safe
                community.
              </Description>
            </>
          ) : (
            <form className="grid gap-2" onSubmit={handleSubmit(handleReportComment)}>
              <textarea
                placeholder="Description of the report"
                className="outline-hidden rounded-md border border-once-300 p-1
                  focus:border-once-500"
                {...register('description', { required: true })}
              />

              {errors.description && (
                <span className="text-center text-error">This field is required</span>
              )}

              <div className="flex justify-center">
                <button
                  className="mr-1 w-full rounded-md border border-once bg-white p-1 text-once
                    hover:text-thrice"
                  type="button"
                  onClick={closeModal}
                >
                  Cancel
                </button>
                <button
                  className="ml-1 w-full rounded-md border-once-700/70 bg-once-700/70 p-1 text-white
                    hover:bg-once-700"
                  type="submit"
                >
                  Report
                </button>
              </div>
            </form>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
};
export default ReportCommentModal;
