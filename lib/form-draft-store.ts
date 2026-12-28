import type { DocumentIdentity, DocumentStore } from './document-draft-session';

type StoredForm = DocumentIdentity & { data: object };
type Storage<T extends StoredForm> = {
  readDrafts: () => T[] | null;
  saveDraft: (draft: T) => boolean;
  deleteDraft: (id: string) => boolean;
  createDraftId: () => string;
};

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

// Each legacy form has its own storage key. Add the type in memory and leave
// existing records untouched until the user explicitly opens and edits one.
export function formDraftStore<T extends StoredForm>(
  storage: Storage<T>,
  type: 'business-employment' | 'work-certificate' | 'formal-letter',
): DocumentStore<T & { documentType: string }> {
  type Document = T & { documentType: string };
  const [clauses, selected] = {
    'business-employment': ['additionalClauses', 'selectedPremiumClauses'],
    'formal-letter': ['additionalParagraphs', 'selectedPremiumParagraphs'],
    'work-certificate': [],
  }[type];

  function valid(value: unknown): value is Document {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }
    const row = value as Record<string, unknown>;
    const data = row['data'];
    if (
      row['documentType'] !== type ||
      typeof row['id'] !== 'string' ||
      !row['id'].trim() ||
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      !('templateId' in data) ||
      typeof data.templateId !== 'string' ||
      ![row['createdAt'], row['updatedAt']].every(
        (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)),
      ) ||
      (selected && !stringList(row[selected]))
    ) {
      return false;
    }
    return Object.entries(data).every(([key, field]) => {
      if (key === clauses) {
        return stringList(field);
      }
      if (type === 'work-certificate' && key === 'isCurrent') {
        return typeof field === 'boolean';
      }
      return typeof field === 'string';
    });
  }

  return {
    requireExplicitOpen: true,
    readDrafts() {
      const rows = storage.readDrafts()?.map((row) => ({ documentType: type, ...row }));
      return rows?.every(valid) ? rows : null;
    },
    saveDraft: (row) => valid(row) && storage.saveDraft(row),
    createDraftId: storage.createDraftId,
    deleteDraft: storage.deleteDraft,
    isDocument: valid,
  };
}
