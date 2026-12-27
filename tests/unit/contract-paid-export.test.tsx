import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import EmploymentContractForm from '@/components/features/business-employment/EmploymentContractForm';
import LeaseAgreementForm from '@/components/features/contract-lease/LeaseAgreementForm';
import SaleAgreementForm from '@/components/features/contract-sale/SaleAgreementForm';
import SalonContractForm from '@/components/features/contract-salon/SalonContractForm';
import VehicleSaleForm from '@/components/features/contract-vehicle/VehicleSaleForm';

const cases = [
  [
    'employment-contract',
    'business-employment',
    EmploymentContractForm,
    {
      employerName: 'کارفرمای نمونه',
      employerAddress: 'نشانی نمونه یک',
      employeeAddress: 'نشانی نمونه دو',
      employerNationalId: '0012345679',
      employerPhone: '09000000000',
      employeeName: 'کارمند نمونه',
      employeeNationalId: '0098765434',
      employeePhone: '09000000001',
      jobTitle: 'کارشناس',
      workplace: 'دفتر نمونه',
      startDate: '2026-12-01',
      contractType: 'permanent',
      baseSalary: '10000000',
      insuranceType: 'تأمین اجتماعی',
      dailyWorkingHours: '8',
      weeklyDaysOff: 'جمعه',
      annualLeave: '26',
    },
  ],
  [
    'lease-agreement',
    'contract-lease',
    LeaseAgreementForm,
    {
      landlordName: 'موجر نمونه',
      landlordNationalId: '0012345679',
      landlordPhone: '09000000000',
      landlordAddress: 'نشانی ساختگی',
      tenantName: 'مستأجر نمونه',
      tenantNationalId: '0098765434',
      tenantPhone: '09000000001',
      tenantAddress: 'نشانی ساختگی',
      propertyAddress: 'ملک نمونه',
      propertyArea: '80',
      startDate: '2026-12-01',
      endDate: '2027-12-01',
      deliveryDate: '2026-12-01',
      depositAmount: '10000000',
      monthlyRent: '1000000',
      paymentDay: '1',
      paymentMethod: 'واریز',
    },
  ],
  [
    'sale-agreement',
    'contract-sale',
    SaleAgreementForm,
    {
      sellerName: 'فروشنده نمونه',
      sellerNationalId: '0012345679',
      sellerPhone: '09000000000',
      sellerAddress: 'نشانی ساختگی',
      buyerName: 'خریدار نمونه',
      buyerNationalId: '0098765434',
      buyerPhone: '09000000001',
      buyerAddress: 'نشانی ساختگی',
      propertyAddress: 'ملک نمونه',
      propertyArea: '80',
      salePrice: '100000000',
      depositAmount: '10000000',
      paymentMethod: 'واریز',
      deliveryDate: '2027-01-01',
      contractDate: '2026-12-01',
      possessionDate: '2027-01-01',
    },
  ],
  [
    'salon-contract',
    'contract-salon',
    SalonContractForm,
    {
      salonName: 'سالن نمونه',
      salonOwnerName: 'مالک نمونه',
      salonOwnerNationalId: '0012345679',
      salonOwnerPhone: '09000000000',
      salonAddress: 'سالن نمونه',
      workerName: 'متخصص نمونه',
      workerNationalId: '0098765434',
      workerPhone: '09000000001',
      serviceType: 'خدمات نمونه',
      startDate: '2026-12-01',
      endDate: '2027-12-01',
      workingHours: '8',
      salaryType: 'ثابت',
      baseSalary: '10000000',
    },
  ],
  [
    'vehicle-sale',
    'contract-vehicle',
    VehicleSaleForm,
    {
      sellerName: 'فروشنده نمونه',
      sellerNationalId: '0012345679',
      sellerPhone: '09000000000',
      sellerAddress: 'نشانی ساختگی',
      buyerName: 'خریدار نمونه',
      buyerNationalId: '0098765434',
      buyerPhone: '09000000001',
      buyerAddress: 'نشانی ساختگی',
      vehicleMake: 'نمونه',
      vehicleModel: 'نمونه',
      vehicleYear: '1405',
      plateNumber: '۱۲ ب ۳۴۵ ایران ۶۷',
      salePrice: '100000000',
      paymentMethod: 'واریز',
    },
  ],
] as const;

const components = [
  'business-employment/EmploymentContractForm',
  'contract-lease/LeaseAgreementForm',
  'contract-sale/SaleAgreementForm',
  'contract-salon/SalonContractForm',
  'contract-vehicle/VehicleSaleForm',
];

// Fill optional fields with the form's own empty defaults; business values are synthetic above.
function seedDraft(index: number) {
  const [, dir, , values] = cases[index]!;
  const source = readFileSync(`components/features/${components[index]}.tsx`, 'utf8');
  const defaults = source.match(/const INITIAL_DATA: [^=]+ = \{([\s\S]*?)\n\};/)?.[1];
  if (!defaults) throw new Error('Missing form defaults');
  const data = Object.fromEntries(
    [...defaults.matchAll(/^\s+(\w+):/gm)].map(([, key]) => [key, '']),
  );
  if (dir === 'business-employment') {
    sessionStorage.setItem(
      `persian-tools.document-tab.v1.${dir}`,
      JSON.stringify({ mode: 'device', id: 'synthetic' }),
    );
  }
  localStorage.setItem(
    `persian-tools.${dir}.v1`,
    JSON.stringify([
      {
        id: 'synthetic',
        data: {
          ...data,
          templateId: 'standard',
          additionalClauses: ['بند اختصاصی نمونه برای کنترل خروجی'],
          ...values,
        },
        selectedPremiumClauses: [],
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    ]),
  );
}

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
        if (denyToken)
          return Response.json({ ok: false, error: 'No remaining credits' }, { status: 402 });
        return Response.json({
          ok: true,
          token: 'synthetic-token',
          reservationId: 'synthetic-reservation',
        });
      }
      if (/^\/fonts\/Vazirmatn-(Regular|Bold)\.ttf$/.test(url)) {
        if (failFont) return new Response(null, { status: 404 });
        const bytes = new Uint8Array(readFileSync(`public${url}`));
        return { ok: true, arrayBuffer: async () => bytes.buffer } as Response;
      }
      return Response.json({ ok: true });
    }),
  );
  return requests;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(cases.map((entry, index) => [entry[0], index] as const))(
  '%s recognizes active subscription and downloads real PDF and Word files',
  async (product, index) => {
    seedDraft(index);
    const requests = mockApi(true);
    const Form = cases[index]![2];
    const popup = vi.spyOn(window, 'open').mockReturnValue(null);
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
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: /^دانلود$/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
    const pdf = await screen.findByRole('button', { name: /PDF/ });
    expect(screen.getByRole('button', { name: 'دانلود Word' })).toBeEnabled();
    fireEvent.click(pdf);
    fireEvent.click(pdf);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1), { timeout: 15000 });
    expect(popup).not.toHaveBeenCalled();
    expect(downloaded?.type).toBe('application/pdf');
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(downloaded!);
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
    await waitFor(() =>
      expect(requests).toEqual([
        { product },
        { reservationId: 'synthetic-reservation', action: 'confirm' },
      ]),
    );
    const word = screen.getByRole('button', { name: 'دانلود Word' });
    await waitFor(() => expect(word).toBeEnabled());
    fireEvent.click(word);
    fireEvent.click(word);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2), { timeout: 15000 });
    const wordBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(downloaded!);
    });
    const zip = await JSZip.loadAsync(wordBytes);
    const content = await zip.file('word/document.xml')?.async('string');
    expect(content).toContain('نمونه');
    expect(content).toContain('بند اختصاصی نمونه برای کنترل خروجی');
    await waitFor(() =>
      expect(requests).toEqual([
        { product },
        { reservationId: 'synthetic-reservation', action: 'confirm' },
        { product },
        { reservationId: 'synthetic-reservation', action: 'confirm' },
      ]),
    );
  },
  25000,
);

it.each(cases.map((entry, index) => [entry[0], index] as const))(
  '%s preserves the export gate for a free account',
  async (_product, index) => {
    seedDraft(index);
    const requests = mockApi(false);
    const Form = cases[index]![2];
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: /^دانلود$/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'دانلود HTML' })).toBeEnabled());
    expect(screen.queryByRole('button', { name: /PDF/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'دانلود Word' })).not.toBeInTheDocument();
    expect(requests).toEqual([]);
  },
);

it.each(cases.map((entry, index) => [entry[0], index] as const))(
  '%s cancels the reservation if the real PDF renderer cannot load fonts',
  async (product, index) => {
    seedDraft(index);
    const requests = mockApi(true, true);
    const Form = cases[index]![2];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: /^دانلود$/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
    const pdf = await screen.findByRole('button', { name: /PDF/ });
    fireEvent.click(pdf);
    await waitFor(() =>
      expect(requests).toEqual([
        { product },
        { reservationId: 'synthetic-reservation', action: 'cancel' },
      ]),
    );
    expect(click).not.toHaveBeenCalled();
    await waitFor(() => expect(pdf).toBeEnabled());
    expect(screen.getByText(/خطا در دانلود فایل/)).toBeInTheDocument();
  },
);

it.each(cases.map((entry, index) => [entry[0], index] as const))(
  '%s cannot download when the server rejects the export reservation',
  async (product, index) => {
    seedDraft(index);
    const requests = mockApi(true, false, true);
    const Form = cases[index]![2];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: /^دانلود$/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
    const pdf = await screen.findByRole('button', { name: /PDF/ });
    fireEvent.click(pdf);
    await waitFor(() => expect(screen.getByText(/خطا در دریافت توکن خروجی/)).toBeInTheDocument());
    expect(click).not.toHaveBeenCalled();
    expect(requests).toEqual([{ product }]);
  },
);

it.each(cases.slice(1).map((entry, index) => [entry[0], index + 1] as const))(
  '%s only saves by choice and keeps the recovered ID at the free limit',
  async (_product, index) => {
    seedDraft(index);
    mockApi(false);
    const entry = cases[index];
    if (!entry) throw new Error('Missing contract fixture');
    const [, dir, Form] = entry;
    const key = `persian-tools.${dir}.v1`;
    const [existing] = JSON.parse(localStorage.getItem(key) ?? '[]');
    localStorage.setItem(key, JSON.stringify([{ ...existing, id: 'earlier' }, existing]));
    const saved = localStorage.getItem(key);
    const { unmount } = render(<Form />);
    const name = screen.getAllByRole('textbox')[0];
    if (!name) throw new Error('Missing party field');
    fireEvent.change(name, { target: { value: 'آزمایش ویرایش پیش‌نویس' } });
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(localStorage.getItem(key)).toBe(saved);
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره پیش‌نویس روی این دستگاه' }));
    const collection = JSON.parse(localStorage.getItem(key) ?? '[]');
    expect(collection.map((d: { id: string }) => d.id)).toEqual(['earlier', 'synthetic']);
    expect(collection[1].createdAt).toBe(existing.createdAt);
    expect(Object.values(collection[1].data)).toContain('آزمایش ویرایش پیش‌نویس');
    fireEvent.click(screen.getByRole('button', { name: 'حذف پیش‌نویس' }));
    fireEvent.click(screen.getByRole('button', { name: 'تأیید حذف از این دستگاه' }));
    unmount();
    expect(JSON.parse(localStorage.getItem(key) ?? '[]')).toEqual([{ ...existing, id: 'earlier' }]);
  },
);
it('preserves unreadable contract storage and tells the user instead of claiming a save', () => {
  mockApi(false);
  const key = 'persian-tools.contract-lease.v1';
  localStorage.setItem(key, '[broken');
  render(<LeaseAgreementForm />);
  expect(screen.getByText(/خواندن پیش‌نویس/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'ذخیره پیش‌نویس روی این دستگاه' })).toBeDisabled();
  expect(localStorage.getItem(key)).toBe('[broken');
});
it('does not present a lost confirmation as a successful charge or cancel a delivered file', async () => {
  seedDraft(1);
  const requests = mockApi(true);
  const realMock = globalThis.fetch;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        requests.push(JSON.parse(String(init.body)));
        return Response.json({ ok: false }, { status: 503 });
      }
      return realMock(url, init);
    }),
  );
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => 'blob:synthetic'),
      revokeObjectURL: vi.fn(),
    }),
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  render(<LeaseAgreementForm />);
  fireEvent.click(screen.getByRole('button', { name: /^دانلود$/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'تأیید سلب مسئولیت' }));
  fireEvent.click(await screen.findByRole('button', { name: 'دانلود Word' }));
  await waitFor(() =>
    expect(requests).toEqual([
      { product: 'lease-agreement' },
      ...Array(2).fill({ reservationId: 'synthetic-reservation', action: 'confirm' }),
    ]),
  );
  expect(click).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/ثبت مصرف اعتبار تأیید نشد/)).toBeInTheDocument();
});

it.each(cases)(
  '%s describes the free HTML draft and paid file terms before collecting contract data',
  (_product, _directory, Form) => {
    const requests = mockApi(false);
    render(<Form />);
    expect(requests).toHaveLength(0);
    const disclosure = screen.getByRole('note', { name: 'شرایط دریافت فایل' });
    expect(disclosure).toHaveTextContent('HTML');
    expect(disclosure).toHaveTextContent('رایگان');
    expect(disclosure).toHaveTextContent('۲ اعتبار');
    expect(disclosure).toHaveTextContent('۳۰ دقیقه');
    expect(disclosure).toHaveTextContent('PDF');
    expect(disclosure).toHaveTextContent('Word');
    const first = document.querySelector('input:not([type=hidden])');
    expect(first).not.toBeNull();
    expect(
      disclosure.compareDocumentPosition(first!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  },
);
