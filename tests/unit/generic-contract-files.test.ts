import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { contractTextToHtml } from '@/lib/contract-tools/export/html';
import { createDocumentPdf } from '@/lib/document-pdf/download';
import { createContractDocx } from '@/lib/document-docx/contract';
import { createWritingDocx } from '@/lib/persian-writing/export-docx';
import { renderContract } from '@/lib/contract-tools/render';
import {
  rentalLeaseTemplate,
  constructionContractorTemplate,
} from '@/lib/contract-tools/templates';
import { DISCLAIMER, DRAFT_WATERMARK } from '@/lib/contract-tools/types';

const cases = [
  [
    'rental-lease',
    rentalLeaseTemplate,
    {
      'landlord.name': 'کاربر نمونه',
      'tenant.name': 'مستأجر نمونه',
      'property.address': 'نشانی آزمایشی',
      depositAmount: '123456',
      monthlyRent: '765432',
    },
  ],
  [
    'construction-contractor',
    constructionContractorTemplate,
    {
      'client.name': 'کاربر نمونه',
      'contractor.name': 'پیمانکار نمونه',
      projectTitle: 'پروژه آزمایشی',
      scopeOfWork: 'اجرای کار آزمایشی',
      contractAmount: '123456',
    },
  ],
] as const;
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const match = url.match(/^\/fonts\/Vazirmatn-(Regular|Bold)\.ttf$/);
      if (!match) throw new Error('Unexpected network call');
      return new Response(Uint8Array.from(readFileSync(`public/fonts/Vazirmatn-${match[1]}.ttf`)));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

it.each(cases)(
  'renders actual RTL PDF and DOCX including legal disclaimer, without skipped text: %s',
  async (id, template, input) => {
    const clauses = template.clauses.filter((c) => c.defaultEnabled || c.required).map((c) => c.id);
    const draft = contractTextToHtml(renderContract(id, template, input, clauses, true), true);
    const clean = contractTextToHtml(renderContract(id, template, input, clauses, false), false);
    expect(draft).toContain(DRAFT_WATERMARK);
    expect(clean).not.toContain(DRAFT_WATERMARK);
    expect(clean).toContain(DISCLAIMER);
    const bytes = await createDocumentPdf(clean, { contract: true });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
    const draftBytes = await createDocumentPdf(draft, { contract: true });
    expect((await PDFDocument.load(draftBytes)).getPageCount()).toBeGreaterThan(0);
    const zip = await JSZip.loadAsync(await (await createContractDocx(clean)).arrayBuffer());
    const xml = await zip.file('word/document.xml')?.async('string');
    expect(xml).toContain('کاربر نمونه');
    expect(xml).toContain(DISCLAIMER);
    expect(xml).toMatch(/<w:bidi(?:\s[^>]*)?\/>/);
    expect(xml).not.toContain(DRAFT_WATERMARK);
  },
);
it('escapes local document contents and preserves the disclaimer', () => {
  const html = contractTextToHtml(`عنوان\n<script>alert(1)</script>\n${DISCLAIMER}`, false);
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  expect(html).not.toContain('<script>');
  expect(html).toContain(DISCLAIMER);
});
it('writing Word contains the exact text, XML-escaped, in RTL paragraphs', async () => {
  const zip = await JSZip.loadAsync(
    await (await createWritingDocx('متن اول & نمونه\n\nمتن دوم')).arrayBuffer(),
  );
  const xml = await zip.file('word/document.xml')?.async('string');
  expect(xml).toContain('متن اول &amp; نمونه');
  expect(xml).toContain('متن دوم');
  expect(xml?.match(/<w:bidi(?:\s[^>]*)?\/>/g)?.length).toBe(3);
});
