import { create } from 'zustand';

type Prompt = {
  /** What logging in is for, e.g. "Log in to like this meme". */
  title: string;
  /** The page that opens after logging in. The current one when left out. */
  returnTo?: string;
};

interface LoginPromptStore {
  prompt: Prompt | null;
  ask: (prompt: Prompt | null) => void;
}

/** What a guest tried to do, or null when the login window is closed. See `LoginModal`. */
const useLoginPrompt = create<LoginPromptStore>((set) => ({
  prompt: null,
  ask: (prompt) => set({ prompt }),
}));

export default useLoginPrompt;
