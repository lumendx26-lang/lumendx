import { useEffect, useState } from 'react';

/**
 * Loads an authenticated file (image / heat map) as a blob and returns an object URL.
 * `loader` must be a stable function returning a Promise<Blob>.
 */
export default function useProtectedFileUrl(loader, deps = []) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let objectUrl;
    let cancelled = false;
    setUrl(null);
    setError(null);
    if (!loader) return undefined;
    loader()
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { url, error, loading: !url && !error };
}
