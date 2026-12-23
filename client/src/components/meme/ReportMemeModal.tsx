import ReportModal from 'components/ReportModal';
import { reportMeme } from './MemeAPI';
import useReportMemeStore from './hooks/useReportMeme';

const ReportMemeModal = () => {
  const { memeId, reportingMeme } = useReportMemeStore();
  if (memeId === null) return null;

  return (
    <ReportModal
      key={memeId}
      subject="meme"
      send={(description) => reportMeme(memeId, description)}
      onClose={() => reportingMeme(null)}
    />
  );
};

export default ReportMemeModal;
