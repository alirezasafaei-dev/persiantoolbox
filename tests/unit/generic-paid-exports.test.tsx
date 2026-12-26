import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ExportPanel from '@/components/features/contract-tools/ExportPanel';
import PersianWritingStudio from '@/components/features/persian-writing/PersianWritingStudio';
import { getCleanExportCreditCost, isExportProduct } from '@/lib/export-products';

const mocks = vi.hoisted(() => ({ premium: true, pdf: vi.fn(), docx: vi.fn(), toast: vi.fn() }));
vi.mock('@/shared/hooks/useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => ({
    isPremium: mocks.premium,
    planId: mocks.premium ? 'basic' : null,
    expiresAt: null,
  }),
}));
vi.mock(import('@/shared/ui/toast-context'), async (importOriginal) => ({
  ...(await importOriginal()),
  useToast: () => ({ showToast: mocks.toast }),
}));
vi.mock('@/components/features/pricing/UpgradeModal', () => ({
  default: () => <div>fixture upgrade</div>,
}));
vi.mock('@/lib/document-pdf/download', () => ({ downloadDocumentPdf: mocks.pdf }));
vi.mock('@/lib/document-docx/contract', () => ({ createContractDocx: mocks.docx }));

const draft = 'پیش‌نویس / غیرنهایی\nقرارداد نمونه\nنام ساختگی';
const clean = 'قرارداد نمونه\nنام ساختگی';
let requests: Record<string, unknown>[];
let deny: boolean;
beforeEach(() => {
  mocks.premium = true;
  vi.clearAllMocks();
  requests = [];
  deny = false;
  mocks.pdf.mockResolvedValue(undefined);
  mocks.docx.mockResolvedValue(new Blob(['synthetic-docx']));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/export/token') {
        requests.push(JSON.parse(String(init?.body)));
        return Response.json(
          deny
            ? { ok: false, error: 'fixture denied' }
            : { ok: true, token: 'fixture-token', reservationId: 'fixture-reservation' },
        );
      }
      throw new Error('Unexpected network');
    }),
  );
  vi.stubGlobal('URL', URL);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:fixture');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('has the explicitly approved 2-credit construction product', () => {
  expect(isExportProduct('construction-contractor')).toBe(true);
  expect(getCleanExportCreditCost('construction-contractor')).toBe(2);
});

it.each([
  ['rental-lease', 'lease-agreement'],
  ['construction-contractor', 'construction-contractor'],
])(
  'gates %s clean PDF with canonical product, then confirms exactly once',
  async (templateId, product) => {
    render(
      <ExportPanel
        renderedText={draft}
        cleanText={clean}
        templateId={templateId}
        isPremium
        paidReady
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: /PDF تمیز/ }));
    await waitFor(() =>
      expect(requests).toEqual([
        { product },
        { reservationId: 'fixture-reservation', action: 'confirm' },
      ]),
    );
    expect(mocks.pdf).toHaveBeenCalledTimes(1);
    expect(mocks.pdf.mock.calls[0]?.[0]).toContain('نام ساختگی');
    expect(mocks.pdf.mock.calls[0]?.[0]).not.toContain('پیش‌نویس / غیرنهایی');
  },
);

it('writing clean TXT reserves the existing writing product before download', async () => {
  render(<PersianWritingStudio />);
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox'), 'متن آزمایشی برای ویرایش');
  await user.click(screen.getByRole('button', { name: /تحلیل و پاک‌سازی/ }));
  await user.click(screen.getByRole('button', { name: /دانلود TXT بدون واترمارک/ }));
  await waitFor(() =>
    expect(requests).toEqual([
      { product: 'writing' },
      { reservationId: 'fixture-reservation', action: 'confirm' },
    ]),
  );
});

it('free draft PDF is real download path but never reserves; clean click offers upgrade', async () => {
  const upgrade = vi.fn();
  render(
    <ExportPanel
      renderedText={draft}
      cleanText={clean}
      templateId="rental-lease"
      isPremium={false}
      paidReady
      onUpgrade={upgrade}
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /PDF با واترمارک/ }));
  expect(mocks.pdf).toHaveBeenCalledTimes(1);
  expect(mocks.pdf.mock.calls[0]?.[0]).toContain('پیش‌نویس / غیرنهایی');
  expect(requests).toEqual([]);
  await user.click(screen.getByRole('button', { name: /PDF تمیز/ }));
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(requests).toEqual([]);
});
it('contract denial never produces a clean file', async () => {
  deny = true;
  render(
    <ExportPanel
      renderedText={draft}
      cleanText={clean}
      templateId="construction-contractor"
      isPremium
      paidReady
    />,
  );
  await userEvent.setup().click(screen.getByRole('button', { name: /PDF تمیز/ }));
  await waitFor(() => expect(requests).toEqual([{ product: 'construction-contractor' }]));
  expect(mocks.pdf).not.toHaveBeenCalled();
});
it('contract generation failure cancels the exact reservation', async () => {
  mocks.pdf.mockRejectedValue(new Error('synthetic font failure'));
  render(
    <ExportPanel
      renderedText={draft}
      cleanText={clean}
      templateId="construction-contractor"
      isPremium
      paidReady
    />,
  );
  await userEvent.setup().click(screen.getByRole('button', { name: /PDF تمیز/ }));
  await waitFor(() =>
    expect(requests).toEqual([
      { product: 'construction-contractor' },
      { reservationId: 'fixture-reservation', action: 'cancel' },
    ]),
  );
});
it('contract incomplete required data blocks every download without a reservation', async () => {
  render(
    <ExportPanel
      renderedText={draft}
      cleanText={clean}
      templateId="rental-lease"
      isPremium
      paidReady={false}
    />,
  );
  for (const name of [/فایل متنی/, /PDF با واترمارک/, /PDF تمیز/, /Word/]) {
    expect(screen.getByRole('button', { name })).toBeDisabled();
  }
  await userEvent.setup().click(screen.getByRole('button', { name: /PDF تمیز/ }));
  expect(requests).toEqual([]);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  expect(mocks.pdf).not.toHaveBeenCalled();
});
it('writing free TXT remains available without token and clean download requires access', async () => {
  mocks.premium = false;
  render(<PersianWritingStudio />);
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox'), 'متن نمونه');
  await user.click(screen.getByRole('button', { name: /تحلیل و پاک‌سازی/ }));
  await user.click(screen.getByRole('button', { name: /دانلود TXT با واترمارک/ }));
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  expect(requests).toEqual([]);
  await user.click(screen.getByRole('button', { name: /دانلود TXT بدون واترمارک/ }));
  expect(screen.getByText('fixture upgrade')).toBeInTheDocument();
  expect(requests).toEqual([]);
});
it('writing denied clean export never downloads, free version still available', async () => {
  deny = true;
  render(<PersianWritingStudio />);
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox'), 'متن نمونه');
  await user.click(screen.getByRole('button', { name: /تحلیل و پاک‌سازی/ }));
  await user.click(screen.getByRole('button', { name: /دانلود TXT بدون واترمارک/ }));
  await waitFor(() => expect(requests).toEqual([{ product: 'writing' }]));
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: /دانلود TXT با واترمارک/ }));
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
});
