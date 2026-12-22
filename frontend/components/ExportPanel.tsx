'use client';

import { useState } from 'react';
import { App } from 'antd';
import { Download } from 'lucide-react';
import { getSessionId } from '@/lib/api';

const FORMATS = [
  { value: 'json', label: 'Download JSON' },
  { value: 'csv', label: 'Download CSV' },
] as const;

export default function ExportPanel({ documentId }: { documentId: number }) {
  const { notification } = App.useApp();
  const [loading, setLoading] = useState<string | null>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  const handleExport = async (format: 'json' | 'csv') => {
    setLoading(format);
    try {
      // Raw fetch, so the axios interceptor in lib/api.ts is not involved and
      // the session header has to be attached by hand. Without it the server
      // has no idea whose document this is and refuses.
      const res = await fetch(
        `${apiUrl}/api/v1/documents/${documentId}/export?format=${format}`,
        { headers: { 'X-Session-Id': getSessionId() } },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'The server refused.' }));
        throw new Error(err.detail);
      }
      const objectUrl = URL.createObjectURL(await res.blob());
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `document_${documentId}_export.${format}`;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      notification.error({
        title: 'Nothing was downloaded',
        description: err instanceof Error && err.message ? err.message : 'Try again in a minute.',
      });
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="flex flex-wrap gap-3">
      {FORMATS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className="btn"
          disabled={loading !== null}
          onClick={() => handleExport(value)}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
