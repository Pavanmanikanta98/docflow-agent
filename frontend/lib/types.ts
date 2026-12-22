/** Shared TypeScript types for DocFlow frontend. */

export type DocumentStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'awaiting_review';

export type DocumentType = 'invoice' | 'contract';

export type FieldValue = string | number | string[] | null | undefined;

export type Fields = Record<string, FieldValue>;

/** Where a value stands in the document text. Offsets are characters. */
export interface FieldEvidence {
  status: 'found' | 'ambiguous' | 'not_found' | 'instruction_only' | 'other_label' | 'not_checked';
  match?: string;
  /** The field whose label the amount really sits beside. */
  label_of?: string;
  quote?: string;
  line?: number;
  page?: number;
  start?: number;
  end?: number;
  items?: FieldEvidence[];
}

export interface DocumentText {
  text: string;
  /** Passages that read as orders to the extractor, as [start, end]. */
  instructions: [number, number][];
}

/** Fields plus the pipeline's own notes under `_` keys. */
export interface ExtractionResult {
  [key: string]: unknown;
  _evidence?: Record<string, FieldEvidence>;
  _field_confidences?: Record<string, number>;
  _review_reasons?: string[];
  _model_confidence?: number;
  _corrections?: Record<string, { from: FieldValue; to: FieldValue }>;
}

export interface Document {
  id: number;
  tenant_id: string;
  document_type: DocumentType;
  document_url: string;
  document_size: number;
  document_mime_type: string;
  status: DocumentStatus;
  extraction_results: ExtractionResult | null;
  confidence_score: number | null;
  human_review_required: boolean | null;
  human_review_comments: string | null;
  human_review_status: 'approved' | 'rejected' | null;
  human_review_rejection_reason: string | null;
  created_at: string;
  updated_at: string | null;
  /** ADR 006 — true while this document is deferred for LLM capacity. */
  waiting_for_capacity: boolean;
  /** ISO 8601 estimate of when processing will resume, when waiting. */
  capacity_wait_estimated_start: string | null;
}

export interface DocumentListResponse {
  documents: Document[];
  total: number;
  page: number;
  page_size: number;
}
