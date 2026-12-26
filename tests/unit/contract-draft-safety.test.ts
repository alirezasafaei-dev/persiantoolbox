import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadDrafts,
  saveDraft,
  deleteDraft,
  type DraftRecord,
} from '@/lib/contract-tools/draft-storage';
import {
  rentalLeaseTemplate,
  constructionContractorTemplate,
} from '@/lib/contract-tools/templates';
import { validateClauseDetails } from '@/lib/contract-tools/types';

const draft: DraftRecord = {
  id: 'one',
  templateId: 'rental-lease',
  templateVersion: '1.0.0',
  createdAt: 123,
  updatedAt: 123,
  inputs: { 'landlord.name': 'نمونه' },
  selectedClauses: ['optional-parking'],
  name: 'نمونه',
};
const key = 'persian-tools.contract-drafts.v1.rental-lease';
describe('contract drafts', () => {
  beforeEach(() => localStorage.removeItem(key));
  it('updates and deletes the original record only, without reviving it', () => {
    expect(saveDraft(draft)).toBe(true);
    expect(saveDraft({ ...draft, inputs: { 'landlord.name': 'تغییر' } })).toBe(true);
    expect(loadDrafts('rental-lease')).toEqual([
      { ...draft, inputs: { 'landlord.name': 'تغییر' }, updatedAt: expect.any(Number) },
    ]);
    expect(deleteDraft('rental-lease', 'one')).toBe(true);
    expect(loadDrafts('rental-lease')).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();
  });
  it.each([
    '{',
    '{}',
    '[{}]',
    JSON.stringify([{ ...draft, templateId: 'construction-contractor' }]),
    JSON.stringify([{ ...draft, inputs: { field: 42 } }]),
  ])('keeps unreadable storage intact', (raw) => {
    localStorage.setItem(key, raw);
    expect(loadDrafts('rental-lease')).toEqual([]);
    expect(saveDraft(draft)).toBe(false);
    expect(deleteDraft('rental-lease', 'one')).toBe(false);
    expect(localStorage.getItem(key)).toBe(raw);
  });
  it('requires only the fields of enabled clauses and validates their units', () => {
    const fields = [rentalLeaseTemplate, constructionContractorTemplate]
      .flatMap((t) => t.optionalClauses)
      .flatMap((c) => (c.detail ? [c.detail] : []));
    expect(fields).toHaveLength(3);
    expect(validateClauseDetails([], {})).toEqual({});
    expect(
      Object.keys(
        validateClauseDetails(fields, {
          storageArea: '-2',
          parkingNumber: '...',
          warrantyMonths: '1.5',
        }),
      ),
    ).toHaveLength(3);
    expect(
      validateClauseDetails(fields, {
        storageArea: '۲٫۵',
        parkingNumber: 'B-10',
        warrantyMonths: '۱۲',
      }),
    ).toEqual({});
  });
});
