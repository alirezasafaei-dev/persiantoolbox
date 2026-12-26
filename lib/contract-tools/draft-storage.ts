import type { ContractTemplateId } from './types';

const DRAFT_STORAGE_KEY = 'persian-tools.contract-drafts.v1';

export type DraftRecord = {
  id: string;
  templateId: ContractTemplateId;
  templateVersion: string;
  createdAt: number;
  updatedAt: number;
  inputs: Record<string, string>;
  selectedClauses: string[];
  name: string;
};

function getStorageKey(templateId: string): string {
  return `${DRAFT_STORAGE_KEY}.${templateId}`;
}

function validDraft(value: unknown, template: ContractTemplateId): value is DraftRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const draft = value as Partial<DraftRecord>;
  return (
    draft.templateId === template &&
    typeof draft.id === 'string' &&
    draft.id.length > 0 &&
    typeof draft.templateVersion === 'string' &&
    typeof draft.name === 'string' &&
    typeof draft.createdAt === 'number' &&
    Number.isFinite(new Date(draft.createdAt).getTime()) &&
    typeof draft.updatedAt === 'number' &&
    Number.isFinite(new Date(draft.updatedAt).getTime()) &&
    !!draft.inputs &&
    typeof draft.inputs === 'object' &&
    !Array.isArray(draft.inputs) &&
    Object.values(draft.inputs).every((item) => typeof item === 'string') &&
    Array.isArray(draft.selectedClauses) &&
    draft.selectedClauses.every((id) => typeof id === 'string')
  );
}

// A missing draft collection is writable. An unreadable collection must be
// preserved until the user can recover it, never replaced with an empty list.
export function readDrafts(templateId: ContractTemplateId): DraftRecord[] | null {
  try {
    const raw = localStorage.getItem(getStorageKey(templateId));
    if (raw === null) {
      return [];
    }
    const drafts: unknown = JSON.parse(raw);
    if (!Array.isArray(drafts) || !drafts.every((item) => validDraft(item, templateId))) {
      return null;
    }
    return new Set(drafts.map((item) => item.id)).size === drafts.length ? drafts : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: DraftRecord): boolean {
  try {
    const drafts = readDrafts(draft.templateId);
    if (!drafts || !validDraft(draft, draft.templateId)) {
      return false;
    }
    const idx = drafts.findIndex((item) => item.id === draft.id);
    const previous = drafts[idx];
    if (previous) {
      drafts[idx] = { ...draft, createdAt: previous.createdAt, updatedAt: Date.now() };
    } else {
      drafts.push(draft);
    }
    const key = getStorageKey(draft.templateId);
    const json = JSON.stringify(drafts);
    localStorage.setItem(key, json);
    return localStorage.getItem(key) === json;
  } catch {
    return false;
  }
}

export function loadDrafts(templateId: ContractTemplateId): DraftRecord[] {
  return readDrafts(templateId) ?? [];
}

export function deleteDraft(templateId: ContractTemplateId, draftId: string): boolean {
  try {
    const key = getStorageKey(templateId);
    const drafts = readDrafts(templateId);
    if (!drafts) {
      return false;
    }
    const remaining = drafts.filter((item) => item.id !== draftId);
    if (remaining.length) {
      localStorage.setItem(key, JSON.stringify(remaining));
    } else {
      localStorage.removeItem(key);
    }
    return readDrafts(templateId)?.every((item) => item.id !== draftId) === true;
  } catch {
    return false;
  }
}

export function getLatestDraft(templateId: ContractTemplateId): DraftRecord | undefined {
  const drafts = loadDrafts(templateId);
  return drafts.sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export function createDraftId(): string {
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
