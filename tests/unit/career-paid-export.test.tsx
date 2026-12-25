import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import CareerWizard from '@/components/features/career-documents/CareerWizard';
import { type CareerDocumentType, type ResumeDraft } from '@/lib/career-documents/types';

const types = ['resume-fa', 'resume-en', 'cover-letter'] as const;
const seed = (documentType: CareerDocumentType) => {
  const draft: ResumeDraft = {
    id: 'synthetic',
    documentType,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    templateId: documentType,
    profile: {
      fullName: documentType === 'resume-en' ? 'Sample Applicant' : 'متقاضی نمونه',
      summary: 'Summary نمونه',
      email: 'sample@example.invalid',
      portfolio: 'https://example.invalid/portfolio',
    },
    experiences: [],
    education: [],
    skills: [{ id: 'a', name: 'Accounting' }],
    languages: [],
    projects: [],
    certifications: [],
    coverLetterRecipient: 'مدیر نمونه',
    coverLetterCompany: 'شرکت نمونه',
    coverLetterPosition: 'کارشناس نمونه',
    coverLetterBody: 'متن آزمایشی اول\nمتن آزمایشی دوم',
  };
  localStorage.setItem('persian-tools.career-drafts.v1', JSON.stringify([draft]));
};

function mockApi(premium: boolean, failFont = false, denyToken = false) {
  const requests: Record<string, unknown>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/subscription/status')
        return Response.json({
          subscription: premium ? { active: true, planId: 'basic' } : null,
          usage: { isPremium: premium },
        });
      if (url === '/api/export/token') {
        requests.push(JSON.parse(String(init?.body)));
        if (denyToken) return Response.json({ ok: false, error: 'No credits' }, { status: 402 });
        return Response.json({
          ok: true,
          token: 'synthetic-token',
          reservationId: 'synthetic-hold',
        });
      }
      if (/^\/fonts\/Vazirmatn-(Regular|Bold)\.ttf$/.test(url)) {
        if (failFont) return new Response(null, { status: 404 });
        return {
          ok: true,
          arrayBuffer: async () => new Uint8Array(readFileSync(`public${url}`)).buffer,
        } as Response;
      }
      return Response.json({ ok: true });
    }),
  );
  return requests;
}

function navigateToExport(documentType: CareerDocumentType) {
  seed(documentType);
  render(<CareerWizard initialDocumentType={documentType} />);
  const count = documentType === 'cover-letter' ? 3 : 9;
  for (let i = 0; i < count; i++)
    fireEvent.click(screen.getByRole('button', { name: 'مرحله بعد' }));
  fireEvent.click(screen.getByRole('button', { name: 'تأیید و دانلود' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
}

function captureDownloads() {
  let downloaded: Blob | undefined;
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn((blob: Blob) => {
        downloaded = blob;
        return 'blob:synthetic';
      }),
      revokeObjectURL: vi.fn(),
    }),
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const popup = vi.spyOn(window, 'open').mockReturnValue(null);
  const bytes = () =>
    new Promise<ArrayBuffer>((resolve, reject) => {
      if (!downloaded) return reject(new Error('No actual file was downloaded'));
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(downloaded);
    });
  return { click, popup, bytes };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(types)(
  '%s recognizes subscription and generates real PDF and directional Word files',
  async (type) => {
    const requests = mockApi(true);
    const { click, popup, bytes } = captureDownloads();
    navigateToExport(type);
    const pdf = await screen.findByRole('button', { name: /PDF/ });
    fireEvent.click(pdf);
    fireEvent.click(pdf);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1), { timeout: 15000 });
    expect(popup).not.toHaveBeenCalled();
    expect((await PDFDocument.load(await bytes())).getPageCount()).toBeGreaterThan(0);
    await waitFor(() =>
      expect(requests).toEqual([
        { product: 'career' },
        { reservationId: 'synthetic-hold', action: 'confirm' },
      ]),
    );
    const word = screen.getByRole('button', { name: 'دانلود Word' });
    await waitFor(() => expect(word).toBeEnabled());
    fireEvent.click(word);
    fireEvent.click(word);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2), { timeout: 15000 });
    const content = await (await JSZip.loadAsync(await bytes()))
      .file('word/document.xml')
      ?.async('string');
    if (type === 'resume-en') {
      expect(content).toContain('Sample Applicant');
      expect(content).not.toContain('<w:bidi/>');
    } else {
      expect(content).toContain('متقاضی نمونه');
      expect(content).toMatch(/<w:bidi(?:\s[^>]*)?\/>/);
    }
    if (type === 'cover-letter') {
      expect(content).toContain('متن آزمایشی اول');
      expect(content).toContain('متن آزمایشی دوم');
    } else {
      expect(content).toContain('https://example.invalid/portfolio');
      expect(content).toContain('Accounting');
    }
    await waitFor(() =>
      expect(requests).toEqual([
        { product: 'career' },
        { reservationId: 'synthetic-hold', action: 'confirm' },
        { product: 'career' },
        { reservationId: 'synthetic-hold', action: 'confirm' },
      ]),
    );
  },
  25000,
);

it.each(types)('%s leaves direct PDF and Word locked for free accounts', async (type) => {
  const requests = mockApi(false);
  navigateToExport(type);
  expect(screen.getByRole('button', { name: 'دانلود HTML' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: /PDF/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'دانلود Word' })).not.toBeInTheDocument();
  expect(requests).toEqual([]);
});

it('cancels reservation when local PDF rendering fails', async () => {
  const requests = mockApi(true, true);
  const { click } = captureDownloads();
  navigateToExport('resume-fa');
  const pdf = await screen.findByRole('button', { name: /PDF/ });
  fireEvent.click(pdf);
  await waitFor(() =>
    expect(requests).toEqual([
      { product: 'career' },
      { reservationId: 'synthetic-hold', action: 'cancel' },
    ]),
  );
  expect(click).not.toHaveBeenCalled();
  await waitFor(() => expect(pdf).toBeEnabled());
});

it('does not export when server rejects exhausted credits', async () => {
  const requests = mockApi(true, false, true);
  const { click } = captureDownloads();
  navigateToExport('resume-fa');
  const pdf = await screen.findByRole('button', { name: /PDF/ });
  fireEvent.click(pdf);
  await waitFor(() => expect(requests).toEqual([{ product: 'career' }]));
  expect(click).not.toHaveBeenCalled();
  await waitFor(() => expect(pdf).toBeEnabled());
});
