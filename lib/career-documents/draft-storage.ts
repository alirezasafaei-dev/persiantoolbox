import type { CareerDocumentType, ResumeDraft } from './types';
import { localPhoto } from './types';
import { FREE_MAX_DRAFTS } from './schemas';
import { createDraftStorage } from '@/lib/draft-storage';

export function isDocument(input: unknown): input is ResumeDraft {
  if (!input || typeof input !== 'object') {
    return false;
  }
  const draft = input as ResumeDraft;
  const strings = (value: unknown, currentJob = false) =>
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, field]) =>
        field === undefined ||
        (currentJob && key === 'isCurrent'
          ? typeof field === 'boolean'
          : typeof field === 'string'),
    );
  return (
    typeof draft.id === 'string' &&
    !!draft.id.trim() &&
    typeof draft.createdAt === 'string' &&
    typeof draft.updatedAt === 'string' &&
    ['resume-fa', 'resume-en', 'cover-letter'].includes(draft.documentType) &&
    strings(draft.profile) &&
    typeof draft.profile.fullName === 'string' &&
    (!draft.profile.photoDataUrl || localPhoto(draft.profile.photoDataUrl)) &&
    (draft.includeContact === undefined || typeof draft.includeContact === 'boolean') &&
    Array.isArray(draft.experiences) &&
    draft.experiences.every((row) => strings(row, true)) &&
    [draft.education, draft.skills, draft.languages, draft.projects, draft.certifications].every(
      (rows) => Array.isArray(rows) && rows.every((row) => strings(row)),
    ) &&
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
