'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SourceText } from './SourceText';
import { FieldLedger } from './FieldLedger';
import type { DocumentText, FieldEvidence, FieldValue, Fields } from '@/lib/types';

export type Phase = 0 | 1 | 2 | 3;

interface EvidenceDeskProps {
  source: DocumentText | null;
  fields: Fields;
  evidence: Record<string, FieldEvidence>;
  phase?: Phase;
  confidences?: Record<string, number>;
  corrections?: Fields;
  onCorrect?: (field: string, value: FieldValue) => void;
  active: string | null;
  onActive: (field: string | null) => void;
  /** Shown instead of the text, e.g. the original file. */
  left?: ReactNode;
  /** Sits on top of the document, e.g. a switch between text and file. */
  toolbar?: ReactNode;
  verdict?: ReactNode;
}

/**
 * The document on the left, the ledger on the right, and a thread between a
 * value and the place it came from. The landing replay and the review screen
 * are the same component, so the page cannot promise a screen that isn't there.
 */
export function EvidenceDesk({
  source,
  fields,
  evidence,
  phase = 3,
  confidences,
  corrections,
  onCorrect,
  active,
  onActive,
  left,
  toolbar,
  verdict,
}: EvidenceDeskProps) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [thread, setThread] = useState<string | null>(null);

  const measure = useCallback(() => {
    const box = root.current?.getBoundingClientRect();
    const pane = scroller.current?.getBoundingClientRect();
    const from = root.current?.querySelector(`[data-span~="${active}"]`);
    const to = root.current?.querySelector(`[data-row="${active}"]`);
    if (!active || !box || !pane || !from || !to) return setThread(null);
    const rects = from.getClientRects();
    const a = rects[rects.length - 1];
    const b = to.getBoundingClientRect();
    const visible = a && a.top >= pane.top - 2 && a.bottom <= pane.bottom + 2;
    // Side by side only: on a phone the two panes are stacked.
    if (!visible || b.left < a.right) return setThread(null);
    const [x1, y1] = [a.right - box.left + 3, a.top + a.height / 2 - box.top];
    const [x2, y2] = [b.left - box.left, b.top - box.top + 22];
    const bend = (x2 - x1) / 2;
    setThread(`M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
  }, [active]);

  // The observer reports once as soon as it starts, which is the first measure.
  useEffect(() => {
    const pane = scroller.current;
    const observer = new ResizeObserver(measure);
    if (root.current) observer.observe(root.current);
    // The document sticks while the ledger scrolls, so the page moves them apart.
    pane?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      pane?.removeEventListener('scroll', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [measure, source, left]);

  const hasLeft = Boolean(left ?? source);

  return (
    <div
      ref={root}
      data-phase={phase}
      className={`relative grid items-start gap-5 lg:gap-14 ${
        hasLeft ? 'lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]' : ''
      }`}
    >
      {hasLeft && (
        <div className="min-w-0 lg:sticky lg:top-20">
          {toolbar}
          <div ref={scroller} className="sheet overflow-auto lg:max-h-[calc(100vh-13rem)]">
          {left ??
            (source && (
              <SourceText
                source={source}
                evidence={evidence}
                phase={phase}
                active={active}
                onActive={onActive}
              />
            ))}
          </div>
        </div>
      )}
      {/* When reviewing on a phone the values come first, the page after. */}
      <div className={`min-w-0 ${onCorrect ? 'max-lg:order-first' : ''}`}>
        <FieldLedger
          fields={fields}
          evidence={evidence}
          confidences={confidences}
          corrections={corrections}
          onCorrect={onCorrect}
          active={active}
          onActive={onActive}
        />
        {verdict && <div className="verdict mt-5">{verdict}</div>}
      </div>
      {thread && phase >= 2 && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block"
        >
          <path
            key={active}
            d={thread}
            pathLength={1}
            className="thread"
            fill="none"
            stroke="var(--action)"
            strokeWidth={1.5}
          />
        </svg>
      )}
    </div>
  );
}
