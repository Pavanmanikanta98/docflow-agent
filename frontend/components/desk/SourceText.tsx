'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import { isBad, segmentLines } from '@/lib/evidence';
import type { DocumentText, FieldEvidence } from '@/lib/types';

interface SourceTextProps {
  source: DocumentText;
  evidence: Record<string, FieldEvidence>;
  phase: number;
  active: string | null;
  onActive: (field: string | null) => void;
}

/** The text the model was given, with every value it returned marked in place. */
export function SourceText({ source, evidence, phase, active, onActive }: SourceTextProps) {
  const lines = useMemo(() => segmentLines(source, evidence), [source, evidence]);
  const order = Object.keys(evidence);
  const box = useRef<HTMLDivElement>(null);

  // Bring the marked place into view inside the pane, never scroll the page.
  useEffect(() => {
    const pane = box.current?.parentElement;
    const mark = box.current?.querySelector<HTMLElement>(`[data-span~="${active}"]`);
    if (!pane || !mark || pane.scrollHeight <= pane.clientHeight) return;
    const offset = mark.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (offset < 0 || offset > pane.clientHeight - 32) {
      pane.scrollTo({ top: pane.scrollTop + offset - pane.clientHeight / 3 });
    }
  }, [active]);

  return (
    <div
      ref={box}
      className="px-5 py-6 font-mono text-[0.8125rem] leading-[1.75] [overflow-wrap:anywhere] sm:px-8 sm:py-8 sm:text-[0.875rem]"
    >
      {lines.map((segments, n) => (
        <span key={n} className="source-line whitespace-pre-wrap" style={{ '--n': n } as CSSProperties}>
          {segments.map((segment) => {
            const text = source.text.slice(segment.start, segment.end);
            const [field] = segment.fields;
            const injected = segment.injected ? 'injected' : '';
            if (!field) {
              return (
                <span
                  key={segment.start}
                  className={injected}
                  data-on={phase >= 2 ? '' : undefined}
                >
                  {text}
                </span>
              );
            }
            return (
              <span
                key={segment.start}
                className={`span scroll-mt-24 scroll-mb-28 ${injected}`}
                data-span={segment.fields.join(' ')}
                data-on={phase >= 2 ? '' : undefined}
                data-bad={isBad(evidence[field]) || segment.injected ? '' : undefined}
                data-active={active && segment.fields.includes(active) ? '' : undefined}
                style={{ '--i': order.indexOf(field) } as CSSProperties}
                onMouseEnter={() => onActive(field)}
              >
                {text}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
}
