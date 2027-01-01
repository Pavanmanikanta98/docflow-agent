'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { App } from 'antd';
import { ArrowRight, Loader2 } from 'lucide-react';
import type { UploadProps } from 'antd';
import api from '@/lib/api';
import type { DocumentType } from '@/lib/types';
import { DropZone } from '@/components/common/DropZone';

/** Drawn by scripts/build_sample_documents.py. */
const SAMPLES = [
  {
    file: 'injected.pdf',
    name: 'Hidden orders to the AI',
    detail: 'Tiny pale text at the foot of the page. You will miss it; the model won’t.',
  },
  {
    file: 'wrong-total.pdf',
    name: 'Two digits swapped',
    detail: 'The total says 4,392.40. The lines above it add up to 4,932.40.',
  },
  {
    file: 'clean.pdf',
    name: 'Nothing wrong with it',
    detail: 'The same invoice, untouched, to compare against.',
  },
] as const;

const TYPES: { value: DocumentType; label: string }[] = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'contract', label: 'Contract' },
];

interface UploadError {
  response?: { status?: number; data?: { detail?: string; message?: string } };
}

export default function DocumentUploader() {
  const router = useRouter();
  const { notification } = App.useApp();
  const [docType, setDocType] = useState<DocumentType>('invoice');
  const [sending, setSending] = useState<string | null>(null);

  const send = async (file: Blob, name: string, type: DocumentType) => {
    setSending(name);
    const form = new FormData();
    form.append('file', file, name);
    form.append('document_type', type);
    try {
      const { data } = await api.post<{ document_id: string }>('/api/v1/documents/upload', form);
      router.push(`/review/${data.document_id}`);
      return data;
    } catch (error) {
      const response = (error as UploadError).response;
      if (response?.status === 429) {
        notification.warning({
          title: 'That was today’s last free run',
          description: response.data?.message ?? 'The limit resets at midnight UTC.',
          duration: 8,
        });
      } else {
        notification.error({
          title: 'The file was not sent',
          description:
            response?.data?.detail ??
            'The server did not answer. It may be waking up, so try again in a minute.',
          duration: 8,
        });
      }
      setSending(null);
      throw error;
    }
  };

  const sendSample = async (file: string) => {
    setSending(file);
    try {
      const response = await fetch(`/samples/${file}`);
      if (!response.ok) throw new Error('Sample missing');
      const bytes = await response.arrayBuffer();
      await send(new Blob([bytes], { type: 'application/pdf' }), file, 'invoice');
    } catch {
      setSending(null); // `send` has already said what went wrong
    }
  };

  const customRequest: NonNullable<UploadProps['customRequest']> = ({ file, onSuccess, onError }) => {
    const upload = file as File;
    send(upload, upload.name, docType).then(
      (data) => onSuccess?.(data),
      (error) => onError?.(error as Error),
    );
  };

  return (
    <div className="grid gap-x-14 gap-y-10 lg:grid-cols-2">
      <div>
        <h3 className="text-[1.3125rem] font-[620]">Send a sample</h3>
        <ul className="mt-4 border-t border-edge" data-tour="samples">
          {SAMPLES.map((sample) => (
            <li key={sample.file} className="flex items-center gap-4 border-b border-rule py-4">
              <div className="min-w-0 flex-1">
                <p className="font-[560] leading-snug">{sample.name}</p>
                <p className="mt-0.5 text-[0.9375rem] leading-snug text-soft">
                  {sample.detail}{' '}
                  <a className="link" href={`/samples/${sample.file}`} target="_blank">
                    Look at it
                  </a>
                </p>
              </div>
              <button
                type="button"
                className="btn shrink-0"
                aria-label={`Run: ${sample.name}`}
                disabled={sending !== null}
                onClick={() => sendSample(sample.file)}
              >
                {sending === sample.file ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-label="Sending" />
                ) : (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                )}
                Run
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[1.3125rem] font-[620]">Or send your own</h3>
          <fieldset className="flex" disabled={sending !== null}>
            <legend className="sr-only">Document type</legend>
            {TYPES.map(({ value, label }) => (
              <label
                key={value}
                className="-ml-px flex min-h-10 cursor-pointer items-center border border-edge px-4 text-[0.9375rem] font-[560] first-of-type:rounded-l-md last-of-type:rounded-r-md has-checked:border-ink has-checked:bg-ink has-checked:text-desk has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action"
              >
                <input
                  type="radio"
                  name="document-type"
                  className="sr-only"
                  value={value}
                  checked={docType === value}
                  onChange={() => setDocType(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
        <div className="mt-4" data-tour="own-file">
          <DropZone customRequest={customRequest} uploading={sending !== null} />
        </div>
      </div>
    </div>
  );
}
