'use client';

import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { PencilLine } from 'lucide-react';
import { describeEvidence, describeSum, fieldName, formatValue, isBad } from '@/lib/evidence';
import type { FieldEvidence, FieldValue, Fields } from '@/lib/types';

interface FieldLedgerProps {
  fields: Fields;
  evidence: Record<string, FieldEvidence>;
  confidences?: Record<string, number>;
  corrections?: Fields;
  onCorrect?: (field: string, value: FieldValue) => void;
  active: string | null;
  onActive: (field: string | null) => void;
}

const LOW_SCORE = 0.75;
const AMOUNTS = new Set(['subtotal', 'tax_amount', 'total_amount']);
/** 4932.40 or 4,932.40. Anything else goes to the server as typed. */
const PLAIN_NUMBER = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

/** A red pencil ring, drawn round a value that has no support. */
function PencilRing() {
  return (
    <svg
      aria-hidden="true"
      className="pencil-ring pointer-events-none absolute -inset-x-3 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+24px)] overflow-visible"
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
    >
      <path
        d="M8 9 C30 -1 78 -1 95 11 C104 22 88 37 48 38 C14 39 -4 30 3 17 C7 9 22 3 44 2"
        pathLength={1}
        fill="none"
        stroke="var(--pencil)"
        strokeWidth={2}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Editor({
  field,
  value,
  onDone,
}: {
  field: string;
  value: FieldValue;
  onDone: (next: FieldValue | null) => void;
}) {
  const isList = Array.isArray(value);
  const [draft, setDraft] = useState(
    isList ? value.join('\n') : value === null || value === undefined ? '' : String(value),
  );
  const finished = useRef(false);
  const finish = (next: FieldValue | null) => {
    if (finished.current) return; // closing the box also takes the focus away
    finished.current = true;
    onDone(next);
  };
  const parse = (): FieldValue => {
    if (isList) return draft.split('\n').map((l) => l.trim()).filter(Boolean);
    const text = draft.trim();
    if (text === '') return null;
    return AMOUNTS.has(field) && PLAIN_NUMBER.test(text) ? Number(text.replaceAll(',', '')) : text;
  };
  return (
    <form
      className="mt-1 flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        finish(parse());
      }}
      // Going straight to Approve, or to another field, must not lose the typed value.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) finish(parse());
      }}
      onKeyDown={(event) => event.key === 'Escape' && finish(value ?? null)}
    >
      {isList || draft.length > 60 ? (
        <textarea
          className="field font-mono text-[0.875rem]"
          rows={4}
          autoFocus
          aria-label={fieldName(field)}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      ) : (
        <input
          className="field max-w-xs font-mono text-[0.9375rem]"
          autoFocus
          aria-label={fieldName(field)}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      )}
      <button type="submit" className="btn min-h-10">
        Keep change
      </button>
    </form>
  );
}

/** Every field, its value, and what the checks found out about it. */
export function FieldLedger({
  fields,
  evidence,
  confidences,
  corrections = {},
  onCorrect,
  active,
  onActive,
}: FieldLedgerProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const current: Fields = { ...fields, ...corrections };
  const sum = describeSum(current);

  return (
    <div>
      <dl className="border-t-2 border-ink">
        {Object.keys(fields).map((field, i) => {
          const corrected = field in corrections;
          const value = current[field];
          const entry = evidence[field];
          const empty = formatValue(value) === '';
          const bad = !corrected && !empty && isBad(entry);
          const score = confidences?.[field];
          const lowScore = !corrected && !empty && score !== undefined && score < LOW_SCORE;
          const traceable = entry?.start !== undefined || entry?.items !== undefined;
          return (
            <div
              key={field}
              data-row={field}
              data-tour={i === 0 ? 'review-first-field' : undefined}
              style={{ '--i': i } as CSSProperties}
              onMouseEnter={() => onActive(field)}
              className={`grid scroll-mt-20 scroll-mb-28 grid-cols-[6.75rem_minmax(0,1fr)_auto] gap-x-4 border-b border-rule px-2 py-2.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] ${
                active === field ? 'bg-sheet' : ''
              }`}
            >
              <dt className="label pt-1">{fieldName(field)}</dt>
              <dd className="min-w-0">
                {editing === field ? (
                  <Editor
                    field={field}
                    value={value}
                    onDone={(next) => {
                      setEditing(null);
                      onCorrect?.(field, next);
                    }}
                  />
                ) : (
                  <div className="row-value">
                    <span
                      className={`relative inline-block max-w-full whitespace-pre-line leading-snug [overflow-wrap:anywhere] ${
                        empty ? 'text-soft' : 'font-[560]'
                      } ${typeof value === 'number' ? 'tabular-nums' : ''}`}
                    >
                      {empty ? 'Not stated' : formatValue(value)}
                      {bad && <PencilRing />}
                    </span>
                  </div>
                )}
                {editing !== field && (corrected || !empty) && (
                  <button
                    type="button"
                    disabled={!traceable || corrected}
                    onFocus={() => onActive(field)}
                    onClick={() => onActive(field)}
                    className={`row-check mt-1 block text-left text-[0.8125rem] leading-snug ${
                      bad ? 'font-[560] text-pencil' : 'text-soft'
                    }`}
                  >
                    {corrected
                      ? `You changed this. It was: ${formatValue(fields[field]) || 'not stated'}`
                      : describeEvidence(entry)}
                    {lowScore && (
                      <span className="block font-[560] text-pencil">
                        Second pass: only {Math.round(score * 100)}% sure
                      </span>
                    )}
                    {confidences && !corrected && score === undefined && (
                      <span className="block">Second pass: no score given</span>
                    )}
                  </button>
                )}
              </dd>
              {onCorrect && editing !== field ? (
                <button
                  type="button"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-soft hover:bg-desk-deep hover:text-ink"
                  aria-label={`Change ${fieldName(field)}`}
                  title={`Change ${fieldName(field)}`}
                  onClick={() => setEditing(field)}
                >
                  <PencilLine className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <span />
              )}
            </div>
          );
        })}
      </dl>
      {sum && (
        <p
          className={`sum mt-3 px-2 text-[0.9375rem] tabular-nums ${
            sum.state === 'differs'
              ? 'font-[560] text-pencil'
              : sum.state === 'agrees'
                ? 'text-agree'
                : 'text-soft'
          }`}
        >
          {sum.text}
        </p>
      )}
    </div>
  );
}
