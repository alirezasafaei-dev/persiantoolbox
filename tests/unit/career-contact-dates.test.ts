import { describe, expect, it } from 'vitest';
import { isDocument } from '@/lib/career-documents/draft-storage';
import { renderDocument } from '@/lib/career-documents/render';
import {
  validateEducation,
  validateExperiences,
  validateProfile,
  validateCoverLetter,
  validateProjects,
  validateCertifications,
  type ResumeDraft,
} from '@/lib/career-documents/types';
import { formatDate, formatDateEn } from '@/lib/career-documents/calculations';

const experience = {
  id: 'one',
  company: 'Sample',
  position: 'Developer',
  startDate: '2025-06-12',
  description: '',
};
const education = {
  id: 'study',
  institution: 'Example',
  degree: 'BS',
  field: 'CS',
  startDate: '2025-10-01',
};
const draft: ResumeDraft = {
  id: 'sample',
  createdAt: '2026-03-21',
  updatedAt: '2026-03-21',
  templateId: 'professional',
  documentType: 'resume-en',
  profile: { fullName: 'Local Example' },
  experiences: [experience],
  education: [education],
  projects: [],
  certifications: [],
  skills: [{ id: 's1', name: 'Testing', level: 'پیشرفته' }],
  languages: [{ id: 'l1', name: 'English', level: 'مادری' }],
};

describe('career timeline', () => {
  it.each(['2024-02-03', '2025-02-29', '1404/12/30', 'not a date'])(
    'rejects reversed or impossible end dates %s in both sections',
    (endDate) => {
      expect(validateExperiences([{ ...experience, endDate }]).join()).toContain('پایان');
      expect(validateEducation([{ ...education, endDate }]).join()).toContain('پایان');
    },
  );
  it('accepts equal civil days, optional dates and a current job without the stale end date', () => {
    expect(validateExperiences([{ ...experience, endDate: experience.startDate }])).toEqual([]);
    expect(validateEducation([{ ...education, endDate: education.startDate }])).toEqual([]);
    expect(validateExperiences([{ ...experience, startDate: '' }])).toEqual([]);
    expect(
      validateExperiences([{ ...experience, startDate: '', endDate: '2024-01-01' }]).join(),
    ).toContain('شروع');
    expect(validateEducation([{ ...education, startDate: '2027-02-29' }]).join()).toContain('شروع');
    const current = { ...experience, isCurrent: true, endDate: '2024-02-03' };
    expect(validateExperiences([current])).toEqual([]);
    const html = renderDocument({ ...draft, experiences: [current] }, { rtl: false });
    expect(html).toContain('Jun 2025');
    expect(html).toContain('Present');
    expect(html).not.toContain('Feb 2024');
  });
  it('compares Jalali and Gregorian civil dates without the device timezone affecting the result', () => {
    expect(formatDate('2026-03-21')).toBe('۱۴۰۵/۱/۱');
    expect(formatDate('۱۴۰۵/۱/۱')).toBe('۱۴۰۵/۱/۱');
    expect(formatDateEn('۱۴۰۵/۱/۱')).toBe('Mar 2026');
    expect(formatDateEn('2026-03')).toBe('Mar 2026');
    expect(
      validateEducation([{ ...education, startDate: '۱۴۰۵/۱/۱', endDate: '2026-03-20' }]).join(),
    ).toContain('پایان');
    expect(
      validateEducation([{ ...education, startDate: '۱۴۰۵/۱/۱', endDate: '2026-03-21' }]),
    ).toEqual([]);
  });
});

it('isolates a phone-only contact from adjacent Persian address text in a resume', () => {
  const html = renderDocument(
    {
      ...draft,
      profile: { fullName: 'نمونه', phone: '+1 202 555 0100', address: 'نشانی آزمایشی' },
    },
    { rtl: true },
  );
  const doc = new DOMParser().parseFromString(html, 'text/html');
  expect(doc.querySelector('.contact [dir="ltr"]')?.textContent).toBe('+۱ ۲۰۲ ۵۵۵ ۰۱۰۰');
});

describe('contact fields, cover letters and document language', () => {
  it.each([
    { phone: 'NOT-A-PHONE' },
    { phone: '---' },
    { phone: '۱۲۳' },
    { linkedin: 'file:///example' },
    { github: 'bad input' },
    { portfolio: 'not a portfolio' },
  ])('flags invalid contact fields instead of silently dropping them %j', (update) => {
    expect(validateProfile({ ...draft.profile, ...update })).not.toEqual([]);
  });
  it('fits a formatted phone and an HTTPS URL, without losing the source on an error', () => {
    const input = {
      ...draft.profile,
      phone: ' +۱ (۲۰۲) ۵۵۵-۰۱۰۰ ',
      portfolio: ' https://example.org/a?b=1&c=2 ',
    };
    expect(validateProfile(input)).toEqual([]);
    expect(renderDocument({ ...draft, profile: input }, { rtl: false })).toContain(
      'https://example.org/a?b=1&amp;c=2',
    );
    expect(input.phone).toBe(' +۱ (۲۰۲) ۵۵۵-۰۱۰۰ ');
  });
  it('adds only expressly included email and phone to the letter, without exporting unused profile details', () => {
    const letter: ResumeDraft = {
      ...draft,
      documentType: 'cover-letter',
      coverLetterBody: 'متن آزمایشی',
      profile: {
        fullName: 'نمونه',
        email: 'qa@example.org',
        phone: '+1 202 555 0100',
        address: 'unused address',
      },
    };
    for (const includeContact of [undefined, false, true]) {
      const current = includeContact === undefined ? letter : { ...letter, includeContact };
      const html = renderDocument(current, { rtl: true, watermark: true });
      expect(html.includes('qa@example.org')).toBe(includeContact === true);
      expect(html.includes('۲۰۲ ۵۵۵ ۰۱۰۰')).toBe(includeContact === true);
      expect(html).not.toContain('unused address');
    }
    expect(validateCoverLetter(letter.profile, '   ')).not.toEqual([]);
  });
  it('validates restored contacts, photo sources and links before use', () => {
    expect(isDocument(draft)).toBe(true);
    expect(isDocument({ ...draft, includeContact: 'true' })).toBe(false);
    expect(isDocument({ ...draft, profile: { fullName: 'Example', phone: false } })).toBe(false);
    const external = {
      ...draft,
      profile: { fullName: 'local', photoDataUrl: 'https://example.org/portrait.png' },
    };
    expect(isDocument(external)).toBe(false);
    expect(renderDocument(external, {})).not.toContain('portrait.png');
    expect(
      validateProjects([{ id: 'project', name: 'sample', url: 'file:///sample' }]).join(),
    ).toContain('پروژه');
    expect(
      validateCertifications([
        { id: 'cert', name: 'sample', url: 'not a link', date: '2025-02-29' },
      ]),
    ).toHaveLength(2);
    expect(
      validateProjects([{ id: 'project', name: 'sample', url: 'https://example.org' }]),
    ).toEqual([]);
    expect(validateCertifications([{ id: 'cert', name: 'sample', date: '2024-02-29' }])).toEqual(
      [],
    );
  });

  it('uses English for title, levels, generated disclaimer and watermark, and escapes restored values', () => {
    const html = renderDocument(
      { ...draft, education: [{ ...education, degree: 'کارشناسی ارشد' }] },
      { rtl: false, watermark: true },
    );
    expect(html).toContain('Master');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(parsed.title).toMatch(/Resume/i);
    expect(parsed.querySelector('.watermark')?.textContent).toContain('PersianToolbox');
    expect(parsed.querySelector('.disclaimer')?.textContent).toMatch(/employment/i);
    expect(parsed.body.textContent).toContain('Advanced');
    expect(parsed.body.textContent).toContain('Native');
    expect(parsed.body.textContent).not.toMatch(/[\u0600-\u06ff]/u);
    const restored = {
      ...draft,
      skills: [{ id: 'test', name: 'Test', level: '<invalid-level>' }],
    } as unknown as ResumeDraft;
    expect(renderDocument(restored, { rtl: false })).not.toContain('<invalid-level>');
  });
});
