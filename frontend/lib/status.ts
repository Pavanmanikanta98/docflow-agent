/** One place that says what a document's status is called and how it looks. */

import { formatCapacityWaitMessage } from './capacityWait';
import type { Document } from './types';

export interface StatusView {
  label: string;
  tone: 'agree' | 'pencil' | 'soft';
  working: boolean;
}

export function describeStatus(doc: Document): StatusView {
  if (doc.waiting_for_capacity) {
    return {
      label: formatCapacityWaitMessage(doc.capacity_wait_estimated_start),
      tone: 'soft',
      working: true,
    };
  }
  // A rejection keeps the status "awaiting_review" (a new status would be a
  // database change), so the decision is read from human_review_status.
  if (doc.human_review_status === 'rejected' && doc.status === 'awaiting_review') {
    return { label: 'Rejected', tone: 'pencil', working: false };
  }
  switch (doc.status) {
    case 'completed':
      return {
        label: doc.human_review_status === 'approved' ? 'Approved by you' : 'Passed every check',
        tone: 'agree',
        working: false,
      };
    case 'awaiting_review':
      return { label: 'Needs you', tone: 'pencil', working: false };
    case 'failed':
      return { label: 'Could not be read', tone: 'pencil', working: false };
    case 'processing':
      return { label: 'Reading', tone: 'soft', working: true };
    default:
      return { label: 'In the queue', tone: 'soft', working: true };
  }
}

export const TONE_CLASS = {
  agree: 'text-agree',
  pencil: 'text-pencil',
  soft: 'text-soft',
} as const;
