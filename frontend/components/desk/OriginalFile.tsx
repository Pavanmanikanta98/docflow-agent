'use client';

import { useEffect, useState } from 'react';
import { getSessionId } from '@/lib/api';

/**
 * The uploaded file itself.
 *
 * The file route is scoped to the browser session, and a browser cannot put a
 * header on an iframe's own request. So the bytes are fetched here, where the
 * session header can be set, and handed over as a blob URL. A session id in the
 * iframe's URL would leak the same secret into history, referrers and logs.
 */
export function OriginalFile({ url, name, mimeType }: { url: string; name: string; mimeType: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fetch(url, { headers: { 'X-Session-Id': getSessionId() } })
      .then((res) => {
        if (!res.ok) throw new Error(`Preview unavailable (${res.status})`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => !cancelled && setGone(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (gone) {
    return <p className="p-8 text-soft">The file has been deleted. Files waiting for review are kept for an hour.</p>;
  }
  if (!blobUrl) return <p className="p-8 text-soft">Loading the file…</p>;
  return (
    <div>
      {mimeType.startsWith('image/') ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise
        <img src={blobUrl} alt={`The uploaded file, ${name}`} className="w-full" />
      ) : (
        <iframe src={blobUrl} title={`The uploaded file, ${name}`} className="h-[70vh] w-full border-0" />
      )}
      <a className="link block p-4 text-[0.9375rem]" href={blobUrl} target="_blank" rel="noreferrer">
        Open the file in a new tab
      </a>
    </div>
  );
}
