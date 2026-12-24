import { useEffect } from 'react';

/** Names the tab. An empty title is for the home page, and undefined keeps the one before. */
const useTitle = (title?: string) => {
  useEffect(() => {
    if (title !== undefined) document.title = title ? `${title} · kpoppop` : 'kpoppop';
  }, [title]);
};

export default useTitle;
