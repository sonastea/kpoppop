import { create } from 'zustand';

interface ReportMemeStore {
  memeId: number | null;
  reportingMeme: (memeId: number | null) => void;
}

/** The meme being reported, or null when the report modal is closed. */
const useReportMemeStore = create<ReportMemeStore>((set) => ({
  memeId: null,
  reportingMeme: (memeId) => set({ memeId }),
}));

export default useReportMemeStore;
