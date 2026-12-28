import type { BusinessDocumentType, BusinessDocumentDraft } from './types';
import { FREE_MAX_DRAFTS } from './schemas';
import { createDraftStorage } from '@/lib/draft-storage';

// Editing text (including an incomplete fraction) must survive a refresh.
// Business validation runs again before preview or export.
const amountField = (value: unknown) =>
  typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));

export function isDocument(input: unknown): input is BusinessDocumentDraft {
  if (!input || typeof input !== 'object') {
    return false;
  }
  const draft = input as BusinessDocumentDraft;
  const strings = (value: unknown) =>
    !!value &&
    typeof value === 'object' &&
    Object.values(value).every((field) => field === undefined || typeof field === 'string');
  return (
    typeof draft.id === 'string' &&
    !!draft.id.trim() &&
    typeof draft.createdAt === 'string' &&
    typeof draft.updatedAt === 'string' &&
    ['invoice', 'proforma', 'receipt'].includes(draft.documentType) &&
    [draft.seller, draft.buyer].every((p) => strings(p) && typeof p.name === 'string') &&
    Array.isArray(draft.items) &&
    draft.items.every(
      (row) =>
        row &&
        typeof row.id === 'string' &&
        typeof row.description === 'string' &&
        (row.unit === undefined || typeof row.unit === 'string') &&
        amountField(row.quantity) &&
        amountField(row.unitPrice),
    ) &&
    [
      draft.notes,
      draft.documentNumber,
      draft.documentDate,
      draft.footer,
      draft.logoDataUrl,
      draft.validUntil,
      draft.deliveryTerms,
      draft.paymentTerms,
      draft.trackingNumber,
      draft.invoiceReference,
      draft.paymentMethod,
    ].every((val) => val === undefined || typeof val === 'string') &&
    [draft.taxPercent, draft.discountPercent].every((v) => v === undefined || amountField(v))
  );
}

const storage = createDraftStorage<BusinessDocumentDraft>({
  validate: isDocument,
  storageKey: 'persian-tools.business-drafts.v1',
  idPrefix: 'bdoc_',
  freeMaxDrafts: FREE_MAX_DRAFTS,
  filterByType: (draft, type) => draft.documentType === (type as BusinessDocumentType),
});

export const {
  readDrafts,
  saveDraft,
  loadDrafts,
  loadDraft,
  deleteDraft,
  getDraftCount,
  canSaveDraft,
  createDraftId,
} = storage;
