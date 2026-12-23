/** What the backend's evidence check says about each field (ADR 009). */

import type { DocumentText, FieldEvidence, FieldValue, Fields } from './types';

/** Internal bookkeeping sits next to the fields under `_` keys; never show it. */
export function visibleFields(results: Record<string, unknown> | null | undefined): Fields {
  const out: Fields = {};
  for (const [key, value] of Object.entries(results ?? {})) {
    if (!key.startsWith('_') && key !== 'confidence_score') out[key] = value as FieldValue;
  }
  return out;
}

const NAMES: Record<string, string> = {
  tax_amount: 'Tax',
  total_amount: 'Total',
  invoice_number: 'Invoice number',
  vendor_name: 'Vendor',
};

export function fieldName(key: string): string {
  const words = NAMES[key] ?? key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatMoney(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatValue(value: FieldValue): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') return formatMoney(value);
  if (Array.isArray(value)) return value.join('\n');
  return String(value);
}

export function isBad(evidence: FieldEvidence | undefined): boolean {
  return ['not_found', 'instruction_only', 'other_label'].includes(evidence?.status ?? '');
}

function place(evidence: FieldEvidence): string {
  if (evidence.line === undefined) return 'in the document';
  return evidence.page && evidence.page > 1
    ? `on page ${evidence.page}, line ${evidence.line}`
    : `on line ${evidence.line}`;
}

/** One short sentence: what the evidence says about this value. */
export function describeEvidence(evidence: FieldEvidence | undefined): string {
  if (!evidence) return 'Not checked against the document';
  const { items } = evidence;
  if (items) {
    const found = items.filter((i) => i.status === 'found' || i.status === 'ambiguous').length;
    return `${found} of ${items.length} found in the document`;
  }
  switch (evidence.status) {
    case 'not_found':
      return 'Not in the document';
    case 'instruction_only':
      return `Only in text aimed at the model, ${place(evidence)}`;
    case 'other_label':
      return `Printed ${place(evidence)} as the ${fieldName(evidence.label_of ?? '').toLowerCase()}, not as this`;
    case 'ambiguous':
      return `Appears more than once, first ${place(evidence)}`;
    case 'not_checked':
      return "In the model's own words, so read it against the source";
    default:
      if (evidence.match === 'date_two_ways') {
        return `Found ${place(evidence)}, but the day and month could be swapped`;
      }
      if (evidence.match === 'loose') return `Close match ${place(evidence)}`;
      if (evidence.match === 'ocr') return `Found ${place(evidence)}, with scan errors`;
      return `Found ${place(evidence)}`;
  }
}

export interface Sum {
  state: 'agrees' | 'differs' | 'unchecked';
  text: string;
}

const asNumber = (value: FieldValue): number | null => {
  if (value === null || value === undefined || value === '' || Array.isArray(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

/** The same sum the backend does in `check_arithmetic`, written out. */
export function describeSum(fields: Fields): Sum | null {
  if (!('total_amount' in fields)) return null;
  const parts = { subtotal: 'subtotal', tax_amount: 'tax', total_amount: 'total' } as const;
  const missing = (Object.keys(parts) as (keyof typeof parts)[]).filter(
    (key) => asNumber(fields[key]) === null,
  );
  if (missing.length > 0) {
    return {
      state: 'unchecked',
      text: `Sum not checked: no ${missing.map((key) => parts[key]).join(' or ')} to add up`,
    };
  }
  const [subtotal, tax, total] = [fields.subtotal, fields.tax_amount, fields.total_amount].map(
    Number,
  );
  const sum = `${formatMoney(subtotal)} + ${formatMoney(tax)} = ${formatMoney(subtotal + tax)}`;
  return Math.abs(subtotal + tax - total) > 0.01
    ? { state: 'differs', text: `${sum}, but the total says ${formatMoney(total)}` }
    : { state: 'agrees', text: `${sum}, and so does the total` };
}

/** Turn a machine reason from the pipeline into a sentence for the reviewer. */
export function describeReason(reason: string): string {
  const [kind, field = '', score = ''] = reason.split(':');
  const name = fieldName(field);
  const percent = (value: string) => `${Math.round(Number(value) * 100)}%`;
  switch (kind) {
    case 'math_mismatch':
      return 'Subtotal plus tax does not equal the total.';
    case 'embedded_instructions':
      return 'The document contains text written to steer an AI.';
    case 'not_found':
      return `${name}: this value is not in the document.`;
    case 'instruction_only':
      return `${name}: this value only appears in the text written to steer an AI.`;
    case 'other_label':
      return `${name}: this amount is only printed as a different field.`;
    case 'missing_field':
      return `${name}: nothing was found. Check the document.`;
    case 'unscored_field':
      return `${name}: the second pass gave it no score.`;
    case 'low_field':
      return `${name}: the second pass was only ${percent(score)} sure.`;
    case 'low_confidence':
      return `Overall, the second pass was only ${percent(field)} sure.`;
    case 'chunk_conflict':
      return `${name}: different pages give different values.`;
    default:
      return reason;
  }
}

export interface Segment {
  start: number;
  end: number;
  fields: string[];
  injected: boolean;
}

/** Cut the text where any highlight starts or ends, so highlights may overlap. */
export function segmentLines(
  { text, instructions }: DocumentText,
  evidence: Record<string, FieldEvidence>,
): Segment[][] {
  const spans = Object.entries(evidence).flatMap(([field, entry]) =>
    (entry.items ?? [entry]).flatMap((e) =>
      e.start === undefined || e.end === undefined
        ? []
        : [{ field, start: e.start, end: e.end }],
    ),
  );
  const cuts = new Set<number>([0, text.length]);
  for (const { start, end } of spans) cuts.add(start).add(end);
  for (const [start, end] of instructions) cuts.add(start).add(end);
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) {
    cuts.add(i).add(i + 1);
  }

  const lines: Segment[][] = [[]];
  const sorted = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i + 1 < sorted.length; i += 1) {
    const [start, end] = [sorted[i], sorted[i + 1]];
    if (text.slice(start, end) === '\n') {
      lines.push([]);
      continue;
    }
    lines[lines.length - 1].push({
      start,
      end,
      fields: spans.filter((s) => s.start <= start && s.end >= end).map((s) => s.field),
      injected: instructions.some(([a, b]) => a <= start && b >= end),
    });
  }
  return lines;
}
