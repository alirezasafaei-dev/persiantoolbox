import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentDraftSession } from '@/lib/document-draft-session';
import * as store from '@/lib/business-documents/draft-storage';
import * as profiles from '@/lib/business-documents/profile-storage';
import { validateItems, type BusinessDocumentDraft } from '@/lib/business-documents/types';

const key = 'persian-tools.business-drafts.v1';
function row(id = 'a', day = 1): BusinessDocumentDraft {
  return {
    id,
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: `2026-01-0${day}T10:00:00Z`,
    documentType: 'invoice',
    templateId: 'invoice',
    seller: { name: id },
    buyer: { name: 'خریدار نمونه' },
    items: [{ id: 'one', description: 'نمونه', quantity: 1, unitPrice: 10 }],
  };
}
function open() {
  const session = new DocumentDraftSession(store, 'invoice');
  session.restore();
  return session;
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
describe('local document editing', () => {
  it('keeps new work within the tab until the user asks for lasting storage', () => {
    const first = open();
    const draft = row();
    expect(first.save(draft, 3)).toBe(true);
    expect(open().current).toEqual(draft);
    expect(localStorage.getItem(key)).toBeNull();
    expect(first.save(draft, 3, true)).toBe(true);
    expect(sessionStorage.getItem(first.key)).not.toContain('خریدار نمونه');
    const restored = open();
    expect(restored.current?.id).toBe(draft.id);
    expect(restored.remove()).toBe(true);
    expect(localStorage.getItem(key)).toBeNull();
    expect(open().current).toBeUndefined();
  });
  it('keeps storage off across reloads when the temporary copy is cleared', () => {
    const session = open();
    session.save(row(), 3);
    expect(session.start('private')).toBe(true);
    session.save(row(), 3);
    expect(open().current).toBeUndefined();
    expect(open().mode).toBe('private');
    expect(localStorage.getItem(key)).toBeNull();
  });
  it('keeps all three existing identifiers and refuses only a fourth new persistent draft', () => {
    const original = [row('a'), row('b', 3), row('c', 2)];
    localStorage.setItem(key, JSON.stringify(original));
    const session = open();
    expect(session.current?.id).toBe('b');
    expect(session.save({ ...row('b', 3), notes: 'ویرایش' }, 3)).toBe(true);
    expect(store.loadDrafts().map((d) => d.id)).toEqual(['a', 'b', 'c']);
    expect(open().current?.notes).toBe('ویرایش');
    expect(session.start()).toBe(true);
    expect(session.save(row('four'), 3, true)).toBe(false);
    expect(session.error).toContain('سقف');
    expect(session.save(row('four'), 100, true)).toBe(true);
    expect(store.loadDrafts()).toHaveLength(4);
  });
  it('never restores a stale entry over another tab’s edit or deletion', () => {
    store.saveDraft(row());
    const session = open();
    store.saveDraft({ ...row(), notes: 'محتوای جدیدتر' });
    expect(session.save({ ...row(), notes: 'نسخه قدیمی' }, 3)).toBe(false);
    expect(session.remove()).toBe(false);
    expect(store.loadDraft('a')?.notes).toEqual('محتوای جدیدتر');
    const other = open();
    store.deleteDraft('a');
    expect(other.save(row(), 3)).toBe(false);
    expect(store.loadDrafts()).toHaveLength(0);
  });
  it('does not silently replace a broken record, session or profile store', () => {
    const malformed = JSON.stringify([{ ...row(), items: null }]);
    localStorage.setItem(key, malformed);
    const session = open();
    expect(session.error).toBeTruthy();
    expect(session.save(row(), 3, true)).toBe(false);
    expect(localStorage.getItem(key)).toBe(malformed);
    sessionStorage.setItem(session.key, 'broken');
    expect(open().save(row(), 3)).toBe(false);
    expect(sessionStorage.getItem(session.key)).toBe('broken');
    const profilesKey = 'persian-tools.business-profiles.v1';
    localStorage.setItem(profilesKey, '{}');
    expect(profiles.saveProfile(profiles.partyToProfile({ name: 'نمونه' }))).toBe(false);
    expect(localStorage.getItem(profilesKey)).toBe('{}');
  });
  it('reports a blocked deletion without losing the selection or reporting success', () => {
    store.saveDraft(row());
    const session = open();
    const blocked = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(session.remove()).toBe(false);
    expect(session.current?.id).toBe('a');
    expect(session.error).toContain('انجام نشد');
    blocked.mockRestore();
    expect(session.remove()).toBe(true);
    expect(store.loadDrafts()).toEqual([]);
  });
  it('handles quota failures during saving without changing the last good copy', () => {
    store.saveDraft(row());
    const session = open();
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(session.save({ ...row(), notes: 'ویرایش' }, 3)).toBe(false);
    expect(session.error).toBeTruthy();
    blocked.mockRestore();
    expect(store.loadDraft('a')?.notes).toBeUndefined();
  });
});
it('rejects invalid tax, discount and final totals before export', () => {
  const items = row().items;
  for (const number of [-1, 105, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(validateItems(items, number, 0)).not.toEqual([]);
    expect(validateItems(items, 0, number)).not.toEqual([]);
  }
  expect(
    validateItems(
      [{ id: 'first', description: 'واحد', quantity: 1, unitPrice: Number.MAX_SAFE_INTEGER }],
      0,
      100,
    ),
  ).not.toEqual([]);
});
