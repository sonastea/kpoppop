import ReportModal from 'components/ReportModal';
import useReportUserStore from 'hooks/useReportUser';
import { reportUser } from './UserAPI';

const ReportUserModal = () => {
  const { user, reportingUser } = useReportUserStore();
  if (!user) return null;

  return (
    <ReportModal
      key={user.id}
      subject="user"
      send={(description) => reportUser(user, description)}
      onClose={() => reportingUser(null)}
      closeAfter={10000}
    />
  );
};

export default ReportUserModal;
