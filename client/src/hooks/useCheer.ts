import { create } from 'zustand';

/** How often there was something to cheer for. The crowd behind the page moves when it changes. */
const useCheer = create<{ cheers: number; cheer: () => void }>((set) => ({
  cheers: 0,
  cheer: () => set(({ cheers }) => ({ cheers: cheers + 1 })),
}));

export default useCheer;
