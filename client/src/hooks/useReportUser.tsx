import { create } from 'zustand';

export type ReportedUser = {
  id: number;
  username: string;
};

interface ReportUserStore {
  user: ReportedUser | null;
  reportingUser: (user: ReportedUser | null) => void;
}

/** The user being reported, or null when the report modal is closed. */
const useReportUserStore = create<ReportUserStore>((set) => ({
  user: null,
  reportingUser: (user) => set({ user }),
}));

export default useReportUserStore;
