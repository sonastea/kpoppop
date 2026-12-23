import { create } from 'zustand';

interface ReportCommentStore {
  commentId: number | null;
  reportingComment: (commentId: number | null) => void;
}

/** The comment being reported, or null when the report modal is closed. */
const useReportCommentStore = create<ReportCommentStore>((set) => ({
  commentId: null,
  reportingComment: (commentId) => set({ commentId }),
}));

export default useReportCommentStore;
