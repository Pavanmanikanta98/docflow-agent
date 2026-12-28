'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ConnectAssistant } from '@/components/ConnectAssistant';
import api from '@/lib/api';
import { describeReason } from '@/lib/evidence';
import { describeStatus, TONE_CLASS } from '@/lib/status';
import type { Document, DocumentListResponse } from '@/lib/types';

const BUSY_MS = 3000;
const IDLE_MS = 15000;

function DocumentRow({ doc }: { doc: Document }) {
  const status = describeStatus(doc);
  const reasons = doc.extraction_results?._review_reasons ?? [];
  const waiting = doc.status === 'awaiting_review' && doc.human_review_status === null;
  return (
    <li className="border-b border-rule">
      <Link
        href={`/review/${doc.id}`}
        className="grid gap-x-8 gap-y-1 px-2 py-4 hover:bg-sheet sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_9rem]"
      >
        <span className="min-w-0">
          <span className="block font-[560] leading-snug [overflow-wrap:anywhere]">
            {doc.document_url}
          </span>
          <span className="label">{doc.document_type === 'invoice' ? 'Invoice' : 'Contract'}</span>
        </span>
        <span className="min-w-0">
          <span className={`block font-[560] leading-snug ${TONE_CLASS[status.tone]}`}>
            {status.label}
          </span>
          {waiting && reasons.length > 0 && (
            <span className="block text-[0.9375rem] leading-snug text-soft">
              {describeReason(reasons[0])}
              {reasons.length > 1 && ` And ${reasons.length - 1} more.`}
            </span>
          )}
        </span>
        <time className="text-[0.9375rem] text-soft tabular-nums sm:text-right" dateTime={doc.created_at}>
          {new Date(doc.created_at).toLocaleString(undefined, {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </time>
      </Link>
    </li>
  );
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[] | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  // The server scopes the list to this browser's session, taken from the
  // X-Session-Id header that api.ts attaches to every request.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const load = async () => {
      let busy = true;
      try {
        const { data } = await api.get<DocumentListResponse>('/api/v1/documents');
        if (stopped) return;
        setDocuments(data.documents);
        setUnreachable(false);
        busy = data.documents.some((doc) => describeStatus(doc).working);
      } catch {
        if (stopped) return;
        setUnreachable(true);
      }
      timer = setTimeout(load, busy ? BUSY_MS : IDLE_MS);
    };
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="pt-10 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 data-tour="documents" className="display text-[clamp(2.25rem,5vw,3.75rem)]">Your documents</h1>
        <Link href="/#upload" data-tour="send-another" className="btn btn-primary">
          Send another
        </Link>
      </div>
      <p className="mt-3 max-w-[40rem] text-soft">
        Only this browser can see them. There is no account, so clearing your browser data loses
        them.
      </p>
      <ConnectAssistant />

      {unreachable && (
        <p role="status" className="mt-6 border-l-4 border-edge pl-4">
          The server is not answering yet. It sleeps when idle and can take a minute to wake. This
          page keeps trying.
        </p>
      )}
      {documents === null && !unreachable && (
        <p role="status" className="mt-10 text-soft">
          Loading your documents…
        </p>
      )}
      {documents?.length === 0 && (
        <p className="mt-10 border-t-2 border-ink pt-5 text-[1.125rem]">
          Nothing here yet.{' '}
          <Link href="/#upload" className="link">
            Send a sample invoice
          </Link>{' '}
          to see how it works.
        </p>
      )}
      {documents && documents.length > 0 && (
        <ul className="mt-8 border-t-2 border-ink" data-testid="documents-list">
          {documents.map((doc) => (
            <DocumentRow key={doc.id} doc={doc} />
          ))}
        </ul>
      )}
    </div>
  );
}
