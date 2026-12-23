import { useEffect, useState } from 'react';

/**
 * Url to show a file that was picked, once it has been read. The Content-Security-Policy of the
 * site blocks the ones of `URL.createObjectURL`.
 */
const useDataUrl = (file?: File) => {
  const [read, setRead] = useState<{ file: File; url: string }>();

  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRead({ file, url: reader.result as string });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  return read?.file === file ? read?.url : undefined;
};

export default useDataUrl;
