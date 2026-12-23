import ReportModal from 'components/ReportModal';
import useReportCommentStore from 'hooks/useReportComment';
import { reportComment } from './UserAPI';

const ReportCommentModal = () => {
  const { commentId, reportingComment } = useReportCommentStore();
  if (commentId === null) return null;

  return (
    <ReportModal
      key={commentId}
      subject="comment"
      send={(description) => reportComment(commentId, description)}
      onClose={() => reportingComment(null)}
      closeAfter={10000}
    />
  );
};

export default ReportCommentModal;
