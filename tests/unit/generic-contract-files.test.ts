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

it('formats section titles but does not promote the first field after each separator', () => {
  const text = renderContract(
    'rental-lease',
    rentalLeaseTemplate,
    {
      signingDate: '2026-03-19',
      startDate: '2026-03-21',
    },
    [],
    true,
  );
  const html = contractTextToHtml(text, true);
  expect(html).toContain('<h1>قرارداد اجاره مسکونی</h1>');
  expect(html).toContain('<h2>مدت و شرایط مالی</h2>');
  expect(html).toContain('<p>تاریخ تنظیم: ۲۰۲۶-۰۳-۱۹ (میلادی)</p>');
  expect(html).toContain('<p>تاریخ شروع اجاره: ۲۰۲۶-۰۳-۲۱ (میلادی)</p>');
});

it('preserves ISO year-month-day visually and in independent PDF text extraction', async () => {
  const date = '۲۰۲۶-۱۲-۲۵';
  const output = await createDocumentPdf(
    contractTextToHtml(`قرارداد\nتاریخ تنظیم: ${date} (میلادی)`, false),
    { contract: true },
  );
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const reader = await getDocument({ data: output, useSystemFonts: false }).promise;
  try {
    const text = await (await reader.getPage(1)).getTextContent();
    const numeric = text.items.flatMap((item) =>
      'str' in item && /[۰-۹-]/.test(item.str) ? [item] : [],
    );
    expect(
      numeric
        .sort((a, b) => a.transform[4] - b.transform[4])
        .map((item) => item.str)
        .join(''),
    ).toContain(date);
  } finally {
    await reader.destroy();
  }
});

it('gives dates, amounts and identifiers LTR runs within a Persian Word paragraph', async () => {
  const text = 'تاریخ ۲۰۲۶-۱۲-۲۵ و ۱۴۰۳/۱۰/۱۱ شماره AB-120 مبلغ ۱۲۳٬۴۵۶٬۷۸۹';
  for (const blob of [
    await createContractDocx(contractTextToHtml(text, false)),
    await createWritingDocx(text),
  ]) {
    const xml = await (await JSZip.loadAsync(await blob.arrayBuffer()))
      .file('word/document.xml')
      ?.async('string');
    const doc = new DOMParser().parseFromString(xml ?? '', 'application/xml');
    expect(doc.querySelector('pPr bidi')).not.toBeNull();
    expect(doc.documentElement.textContent).toContain(text);
    for (const token of ['۲۰۲۶-۱۲-۲۵', '۱۴۰۳/۱۰/۱۱', 'AB-120', '۱۲۳٬۴۵۶٬۷۸۹']) {
      const run = Array.from(doc.querySelectorAll('r')).find(
        (entry) => entry.querySelector('t')?.textContent === token,
      );
      expect(run?.querySelector('rtl')?.getAttribute('w:val'), token).toBe('false');
    }
  }
});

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
