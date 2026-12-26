import type { CareerDocumentType, ResumeDraft } from './types';
import { FREE_MAX_DRAFTS } from './schemas';
import { createDraftStorage } from '@/lib/draft-storage';

export function isDocument(input: unknown): input is ResumeDraft {
  if (!input || typeof input !== 'object') {
    return false;
  }
  const draft = input as ResumeDraft;
  const strings = (value: unknown) =>
    !!value &&
    typeof value === 'object' &&
    Object.values(value).every(
      (field) => field === undefined || typeof field === 'string' || typeof field === 'boolean',
    );
  return (
    typeof draft.id === 'string' &&
    !!draft.id.trim() &&
    typeof draft.createdAt === 'string' &&
    typeof draft.updatedAt === 'string' &&
    ['resume-fa', 'resume-en', 'cover-letter'].includes(draft.documentType) &&
    strings(draft.profile) &&
    typeof draft.profile.fullName === 'string' &&
    [
      draft.experiences,
      draft.education,
      draft.skills,
      draft.languages,
      draft.projects,
      draft.certifications,
    ].every((rows) => Array.isArray(rows) && rows.every(strings)) &&
    [
      draft.coverLetterRecipient,
      draft.coverLetterCompany,
      draft.coverLetterPosition,
      draft.coverLetterBody,
    ].every((val) => val === undefined || typeof val === 'string')
  );
}

const storage = createDraftStorage<ResumeDraft>({
  validate: isDocument,
  storageKey: 'persian-tools.career-drafts.v1',
  idPrefix: 'cdoc_',
  freeMaxDrafts: FREE_MAX_DRAFTS,
  filterByType: (draft, type) => draft.documentType === (type as CareerDocumentType),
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
