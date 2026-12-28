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

it('keeps a short numbered clause and its mixed-script identifier on one A4 page', async () => {
  const text = [
    'قرارداد',
    ...Array.from({ length: 39 }, () => 'سطر آزمایشی'),
    'ماده ۱ - پارکینگ:',
    'پارکینگ شماره P-۱۸۳ در اختیار مستأجر قرار می‌گیرد.',
  ].join('\n');
  const bytes = await createDocumentPdf(contractTextToHtml(text, false), { contract: true });
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const file = await getDocument({ data: bytes, useSystemFonts: false }).promise;
  try {
    expect(file.numPages).toBe(2);
    const pages: string[] = [];
    for (let i = 1; i <= file.numPages; i++) {
      const page = await file.getPage(i);
      expect(page.view.slice(2)).toEqual([595, 842]);
      const content = await page.getTextContent();
      const parts = content.items.flatMap((item) => ('str' in item ? [item] : []));
      for (const part of parts.filter((item) => item.str.trim())) {
        expect(part.transform[5]).toBeGreaterThanOrEqual(48);
        expect(part.transform[4]).toBeGreaterThanOrEqual(47);
        expect(part.transform[4] + part.width).toBeLessThanOrEqual(549);
      }
      pages.push(
        parts
          .map((part) => part.str)
          .join('')
          .replace(/\s/g, ''),
      );
    }
    expect(pages[0]).not.toContain('ماده');
    expect(pages[1]).toContain('ماده');
    expect(pages[1]).toContain('پارکینگ');
    expect(pages[1]).toContain('۱۸۳');
  } finally {
    await file.destroy();
  }
});

it('keeps formatted phone text searchable beside both short and long Persian labels', async () => {
  const values = ['+98 900 000 0001', '+۱ (۲۰۲) ۵۵۵-۰۱۰۰', '۰۲۱-۲۲۲۲۲۲۲۲'];
  const labels = ['تلفن', 'تلفن کارمند', 'تلفن مالک', 'شماره تلفن خریدار', 'تلفن موجر'];
  const rows = labels.flatMap((label) => values.map((value) => `${label}: ${value}`));
  const html = contractTextToHtml(['قرارداد', ...rows].join('\n'), false);
  const bytes = await createDocumentPdf(html, { contract: true });
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data: bytes, useSystemFonts: false }).promise;
  try {
    const content = await (await doc.getPage(1)).getTextContent();
    const text = content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join('');
    for (const phone of values) {
      expect(text.split(phone)).toHaveLength(labels.length + 1);
    }
  } finally {
    await doc.destroy();
  }
});

it.each(cases)(
  'keeps both role-specific signature and date lines in the %s Word export',
  async (id, template, input) => {
    const [first, second] = id === 'rental-lease' ? ['موجر', 'مستأجر'] : ['کارفرما', 'پیمانکار'];
    const text = renderContract(id, template, input, [], false);
    const html = contractTextToHtml(text, false);
    const blob = await createContractDocx(html);
    const xml = await (await JSZip.loadAsync(await blob.arrayBuffer()))
      .file('word/document.xml')
      ?.async('string');
    const document = new DOMParser().parseFromString(xml ?? '', 'application/xml');
    expect(document.querySelector('parsererror')).toBeNull();
    const lines = Array.from(document.querySelectorAll('p')).filter((p) =>
      p.textContent?.startsWith('امضای'),
    );
    expect(lines).toHaveLength(2);
    for (const [index, role] of [first, second].entries()) {
      const paragraph = lines[index];
      if (!paragraph) {
        throw new Error('Missing role signature');
      }
      expect(paragraph.textContent).toContain(`امضای ${role}`);
      expect(paragraph.textContent).toContain('تاریخ');
      expect(paragraph.querySelector('keepLines')).not.toBeNull();
    }
    expect(lines[0]?.querySelector('keepNext')).not.toBeNull();
  },
);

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

it.each(['+98 900 000 0001', '+۱ (۲۰۲) ۵۵۵-۰۱۰۰', '۰۲۱-۲۲۲۲۲۲۲۲'])(
  'keeps the submitted phone groups in left-to-right reading order in an RTL PDF: %s',
  async (phone) => {
    const bytes = await createDocumentPdf(contractTextToHtml(`قرارداد\nتلفن: ${phone}`, false), {
      contract: true,
    });
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await getDocument({ data: bytes, useSystemFonts: false }).promise;
    try {
      const text = await (await pdf.getPage(1)).getTextContent();
      const visual = text.items
        .flatMap((item) => ('str' in item && /[+()0-9۰-۹-]/u.test(item.str) ? [item] : []))
        .sort((a, b) => a.transform[4] - b.transform[4])
        .map((item) => item.str)
        .join('');
      expect(visual.replace(/\s/g, '')).toContain(phone.replace(/\s/g, ''));
    } finally {
      await pdf.destroy();
    }
  },
);

it('keeps grouped phone numbers and Latin phrases together in RTL Word runs', async () => {
  const values = ['+98 900 000 0001', '+۱ (۲۰۲) ۵۵۵-۰۱۰۰', 'QA Sample', 'Example College'];
  const source = values.map((value) => `نمونه: ${value} و متن`).join('\n');
  const doc = await createContractDocx(contractTextToHtml(source, false));
  const xml = await (await JSZip.loadAsync(await doc.arrayBuffer()))
    .file('word/document.xml')
    ?.async('string');
  const root = new DOMParser().parseFromString(xml ?? '', 'application/xml');
  for (const value of values) {
    const run = Array.from(root.querySelectorAll('r')).find((entry) => entry.textContent === value);
    expect(run?.querySelector('rtl')?.getAttribute('w:val'), value).toBe('false');
  }
});
