import { create } from 'zustand';

interface RemoveMemeStore {
  confirming: boolean;
  /** Kept after closing the dialog, so that it doesn't change while it fades out. */
  memeId: number | null;
  open: (memeId: number) => void;
  close: () => void;
}

/** The meme whose removal has to be confirmed. */
const useRemoveMemeStore = create<RemoveMemeStore>((set) => ({
  confirming: false,
  memeId: null,
  open: (memeId) => set({ confirming: true, memeId }),
  close: () => set({ confirming: false }),
}));

export default useRemoveMemeStore;
