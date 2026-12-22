'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { App } from 'antd';
import { ArrowLeft } from 'lucide-react';
import api from '@/lib/api';
import ExportPanel from '@/components/ExportPanel';
import { EvidenceDesk } from '@/components/desk/EvidenceDesk';
import { OriginalFile } from '@/components/desk/OriginalFile';
import { describeReason, isBad, visibleFields } from '@/lib/evidence';
import { describeStatus, TONE_CLASS } from '@/lib/status';
import type { Document, DocumentText, FieldValue, Fields } from '@/lib/types';

const POLL_MS = 2000;

interface ReviewError {
  response?: { data?: { detail?: string } };
}

/** The document, refreshed until the pipeline is done with it. */
function useDocument(id: string) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [problem, setProblem] = useState<'missing' | 'unreachable' | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const load = async () => {
      try {
        const { data } = await api.get<Document>(`/api/v1/documents/${id}`);
        if (stopped) return;
        setDoc(data);
        setProblem(null);
        if (describeStatus(data).working) timer = setTimeout(load, POLL_MS);
      } catch (error) {
        if (stopped) return;
        const status = (error as { response?: { status?: number } }).response?.status;
        setProblem(status === 404 ? 'missing' : 'unreachable');
        if (status !== 404) timer = setTimeout(load, POLL_MS * 2);
      }
    };
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id]);

  return { doc, problem };
}

function Working({ label }: { label: string }) {
  return (
    <div className="mt-10 max-w-2xl" role="status">
      <div className="sheet relative h-64 overflow-hidden p-8" aria-hidden="true">
        {[72, 48, 0, 88, 80, 0, 60, 64].map((width, i) => (
          <div key={i} className="mb-3 h-3 bg-desk-deep" style={{ width: `${width}%` }} />
        ))}
        <div className="working-rule absolute inset-x-0 top-0 h-0.5 bg-action" />
      </div>
      <p className="mt-5 text-[1.25rem] font-[560]">{label}…</p>
      <p className="mt-1 text-soft">
        The text is read first, then the fields, then every field is checked. You can leave; it will
        be in{' '}
        <Link className="link" href="/documents">
          your documents
        </Link>
        .
      </p>
    </div>
  );
}

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { notification } = App.useApp();
  const { doc, problem } = useDocument(id);
  const [source, setSource] = useState<DocumentText | null>(null);
  const [view, setView] = useState<'text' | 'file'>('text');
  const [active, setActive] = useState<string | null>(null);
  const [corrections, setCorrections] = useState<Fields>({});
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const reasonBox = useRef<HTMLTextAreaElement>(null);

  const results = doc?.extraction_results;
  const fields = useMemo(() => visibleFields(results), [results]);
  const evidence = useMemo(() => results?._evidence ?? {}, [results]);
  const order = useMemo(() => Object.keys(fields), [fields]);
  const open = doc?.status === 'awaiting_review' && doc.human_review_status === null;
  const reasons = results?._review_reasons ?? [];

  // The text is kept only while a document waits for review.
  useEffect(() => {
    if (!open) return;
    let ignore = false;
    api
      .get<DocumentText>(`/api/v1/documents/${id}/text`)
      .then(({ data }) => !ignore && setSource(data))
      .catch(() => {}); // expired: the ledger still quotes each line
    return () => {
      ignore = true;
    };
  }, [id, open]);

  const correct = (field: string, value: FieldValue) => {
    setCorrections((current) => {
      const next = { ...current };
      const same = JSON.stringify(value ?? null) === JSON.stringify(fields[field] ?? null);
      if (same || String(value) === String(fields[field])) delete next[field];
      else next[field] = value;
      return next;
    });
  };

  const submit = useCallback(
    async (decision: 'approved' | 'rejected') => {
      setSubmitting(true);
      try {
        await api.post(`/api/v1/documents/${id}/review`, {
          job_id: id,
          human_review_status: decision,
          human_review_rejection_reason: decision === 'rejected' ? reason.trim() : null,
          corrections:
            decision === 'approved' && Object.keys(corrections).length > 0 ? corrections : null,
        });
        notification.success({ title: decision === 'approved' ? 'Approved' : 'Rejected' });
        router.push('/documents');
      } catch (error) {
        notification.error({
          title: 'Your decision was not saved',
          description:
            (error as ReviewError).response?.data?.detail ??
            'The server did not answer. Try again in a minute.',
        });
        setSubmitting(false);
      }
    },
    [corrections, id, notification, reason, router],
  );

  useEffect(() => {
    if (!open || submitting) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest('input, textarea, [contenteditable]')) return;
      const step = { j: 1, k: -1 }[event.key];
      if (step) {
        const at = active ? order.indexOf(active) : step > 0 ? -1 : order.length;
        const next = order[Math.min(order.length - 1, Math.max(0, at + step))] ?? null;
        setActive(next);
        document.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: 'nearest' });
        // After the render, so the pane has already scrolled to the marked line.
        requestAnimationFrame(() =>
          document.querySelector(`[data-span~="${next}"]`)?.scrollIntoView({ block: 'nearest' }),
        );
      } else if (event.key === 'r') {
        event.preventDefault();
        setRejecting(true);
        requestAnimationFrame(() => reasonBox.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, open, order, submitting]);

  if (!doc) {
    return (
      <p role="status" className="pt-14 text-[1.125rem]">
        {problem === 'missing' ? (
          <>
            This document is not in your list.{' '}
            <Link className="link" href="/documents">
              Go to your documents
            </Link>
          </>
        ) : problem === 'unreachable' ? (
          'The server is not answering yet. It may be waking up. Still trying…'
        ) : (
          'Opening the document…'
        )}
      </p>
    );
  }

  const status = describeStatus(doc);
  const unsupported = order.filter((f) => isBad(evidence[f]) && !(f in corrections)).length;
  const changed = Object.keys(corrections).length;

  return (
    <div className="pt-6 sm:pt-8">
      <Link href="/documents" className="inline-flex min-h-11 items-center gap-2 text-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Your documents
      </Link>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
        <h1 className="text-[1.75rem] font-[640] leading-tight tracking-[-0.015em] [overflow-wrap:anywhere]">
          {doc.document_url}
        </h1>
        <p className={`font-[560] ${TONE_CLASS[status.tone]}`}>{status.label}</p>
      </div>

      {status.working && <Working label={status.label} />}

      {doc.status === 'failed' && (
        <p className="mt-6 max-w-2xl border-l-4 border-pencil pl-4 text-[1.0625rem]">
          Either no text could be read from this file, or the model gave no usable answer. The file
          has been deleted.{' '}
          <Link className="link" href="/#upload">
            Send it again
          </Link>
        </p>
      )}

      {open && reasons.length > 0 && (
        <div data-tour="review-reason" className="mt-5 max-w-3xl border-l-4 border-pencil pl-4">
          <h2 className="font-[640] text-pencil">Why it was held</h2>
          <ul className="mt-0.5 leading-relaxed">
            {reasons.map((item) => (
              <li key={item}>{describeReason(item)}</li>
            ))}
          </ul>
        </div>
      )}
      {doc.human_review_status === 'rejected' && (
        <p className="mt-5 max-w-3xl border-l-4 border-pencil pl-4">
          You rejected this. Reason: {doc.human_review_rejection_reason || 'none given'}
        </p>
      )}
      {doc.status === 'completed' && (
        <div className="mt-5" data-tour="review-export">
          <ExportPanel documentId={doc.id} />
        </div>
      )}

      {order.length > 0 && (
        <div className="mt-7">
          <EvidenceDesk
            source={open ? source : null}
            left={
              open && source && view === 'file' ? (
                <OriginalFile
                  url={`${api.defaults.baseURL}/api/v1/documents/${id}/file`}
                  name={doc.document_url}
                  mimeType={doc.document_mime_type}
                />
              ) : undefined
            }
            toolbar={
              open && source && (
                <div className="mb-3 flex gap-6" role="group" aria-label="Show the document as">
                  {(['text', 'file'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={view === option}
                      onClick={() => setView(option)}
                      className={`min-h-11 cursor-pointer border-b-[3px] font-[560] ${
                        view === option ? 'border-ink' : 'border-transparent text-soft hover:text-ink'
                      }`}
                    >
                      {option === 'text' ? 'What the model read' : 'Original file'}
                    </button>
                  ))}
                </div>
              )
            }
            fields={fields}
            evidence={evidence}
            confidences={results?._field_confidences}
            corrections={corrections}
            onCorrect={open ? correct : undefined}
            active={active}
            onActive={setActive}
          />
        </div>
      )}

      {open && (
        <div
          data-tour="review-decision"
          className="sticky bottom-0 z-30 -mx-4 mt-8 border-t border-edge bg-desk px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-8 sm:px-8"
        >
          {rejecting ? (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (reason.trim()) submit('rejected');
              }}
            >
              <label className="min-w-60 flex-1">
                <span className="label">What is wrong with it?</span>
                <textarea
                  ref={reasonBox}
                  rows={2}
                  className="field mt-1 block"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  onKeyDown={(event) => event.key === 'Escape' && setRejecting(false)}
                />
              </label>
              <button type="button" className="btn" onClick={() => setRejecting(false)}>
                Back
              </button>
              <button type="submit" className="btn btn-danger" disabled={submitting || !reason.trim()}>
                Reject it
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[0.9375rem] text-soft">
                {unsupported > 0
                  ? `${unsupported} ${unsupported === 1 ? 'value has' : 'values have'} no support in the document.`
                  : 'Compare the values with the document.'}
                <span className="hidden lg:inline"> J and K move through the fields, R rejects.</span>
              </p>
              <div className="flex w-full gap-3 sm:w-auto">
                <button
                  type="button"
                  className="btn btn-danger flex-1"
                  disabled={submitting}
                  onClick={() => setRejecting(true)}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-primary flex-[2] whitespace-nowrap"
                  disabled={submitting}
                  onClick={() => submit('approved')}
                >
                  {changed > 0
                    ? `Approve with ${changed} ${changed === 1 ? 'change' : 'changes'}`
                    : 'Approve'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
